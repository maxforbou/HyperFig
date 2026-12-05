import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const html=fs.readFileSync(new URL('./gtriangles.html',import.meta.url),'utf8');
const source=html.match(/\/\/ ==== GTRI ENGINE \(pure\) ====([\s\S]*?)\/\/ ==== END GTRI ENGINE ====/);
assert(source,'engine block markers');
const context={Math,console};vm.createContext(context);vm.runInContext(source[1]+'\nthis.GTRI=GTRI;',context);
const G=context.GTRI;
let passed=0,failed=0;
function test(name,fn){try{fn();passed++;console.log('ok',name);}catch(e){failed++;console.error('not ok',name,'\n ',e.stack);}}
function close(a,b,tol=1e-8){assert(Number.isFinite(a)&&Number.isFinite(b),`${a}, ${b}`);assert(Math.abs(a-b)<=tol*Math.max(1,Math.abs(a),Math.abs(b)),`${a} != ${b}`);}
let seed=0x41c6ce57;function random(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;}
const pairs=[[1,2],[0,2],[0,1]];
function randomVertices(p,crossed=false){let v;for(let n=0;n<100000;n++){v=p.types.map(t=>t==='V'?(.08+.84*Math.PI*random()):t==='U'?(.08+2.5*random()):0);if(G.realizable(p,crossed,v)&&G.det(G.gram(p,crossed,v))<-.00001)return v;}throw Error('cannot generate '+p.name);}
for(const p of G.patterns){for(const crossed of [false,true]){if(crossed&&!p.crossable)continue;test(`${p.name}${crossed?' crossed':''}: construction reproduces Gram and six quantities`,()=>{for(let sample=0;sample<30;sample++){const v=randomVertices(p,crossed),mat=G.gram(p,crossed,v),q=G.quantities(p,crossed,v),f=G.figure({pattern:p,crossed,vertices:v});for(let i=0;i<3;i++)for(let j=0;j<3;j++)close(f.gram[i][j],mat[i][j],2e-8);for(let i=0;i<6;i++){if(Number.isFinite(q[i]))close(f.quantities[i],q[i]);else assert.equal(f.quantities[i],q[i]);}for(let k=0;k<3;k++)if(p.types[k]==='U')for(const foot of f.feet[k]){const n=f.normals[foot.line];close(n[0]*foot.lorentz[0]+n[1]*foot.lorentz[1]-n[2]*foot.lorentz[2],0);}}});}}
test('realizability is exactly det G < 0 on random Gram data',()=>{for(const p of G.patterns)for(const crossed of [false,true]){if(crossed&&!p.crossable)continue;for(let i=0;i<1000;i++){const v=p.types.map(t=>t==='V'?(.02+.96*Math.PI*random()):t==='U'?(.005+3*random()):0),d=G.det(G.gram(p,crossed,v));assert.equal(G.realizable(p,crossed,v),d<0);if(d<0)assert(G.figure({pattern:p,crossed,vertices:v}).detG<0);else assert.throws(()=>G.figure({pattern:p,crossed,vertices:v}));}}});
console.log(`\n${passed} passed, ${failed} failed`);if(failed)process.exitCode=1;
