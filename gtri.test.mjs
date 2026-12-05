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
function randomVertices(p,crossed=false){let v;for(let n=0;n<100000;n++){v=p.types.map(t=>t==='V'?(.08+.84*Math.PI*random()):t==='U'?(.08+2.5*random()):0);if(G.realizable(p,crossed,v)&&G.det(G.gram(p,crossed,v))<-.00001&&(p.name!=='VVV'||v[0]+v[1]+v[2]<Math.PI))return v;}throw Error('cannot generate '+p.name);}
for(const p of G.patterns){for(const crossed of [false,true]){if(crossed&&!p.crossable)continue;test(`${p.name}${crossed?' crossed':''}: construction reproduces Gram and six quantities`,()=>{for(let sample=0;sample<30;sample++){const v=randomVertices(p,crossed),mat=G.gram(p,crossed,v),q=G.quantities(p,crossed,v),f=G.figure({pattern:p,crossed,vertices:v});for(let i=0;i<3;i++)for(let j=0;j<3;j++)close(f.gram[i][j],mat[i][j],2e-8);for(let i=0;i<6;i++){if(Number.isFinite(q[i]))close(f.quantities[i],q[i]);else assert.equal(f.quantities[i],q[i]);}for(let k=0;k<3;k++)if(p.types[k]==='U')for(const foot of f.feet[k]){const n=f.normals[foot.line];close(n[0]*foot.lorentz[0]+n[1]*foot.lorentz[1]-n[2]*foot.lorentz[2],0);}}});}}
test('realizability is exactly det G < 0 on random Gram data',()=>{for(const p of G.patterns)for(const crossed of [false,true]){if(crossed&&!p.crossable)continue;for(let i=0;i<1000;i++){const v=p.types.map(t=>t==='V'?(.02+.96*Math.PI*random()):t==='U'?(.005+3*random()):0),d=G.det(G.gram(p,crossed,v));assert.equal(G.realizable(p,crossed,v),d<0);if(d<0)assert(G.figure({pattern:p,crossed,vertices:v}).detG<0);else assert.throws(()=>G.figure({pattern:p,crossed,vertices:v}));}}});
// Section 5: inverse solution of every admissible data choice.
function admissibleIds(p,q){return [0,1,2,3,4,5].filter(i=>Number.isFinite(q[i])&&!(i<3&&p.types[i]==='I'));}
for(const p of G.patterns)for(const crossed of [false,true]){
 if(crossed&&!p.crossable)continue;
 test(`${p.name}${crossed?' crossed':''}: every admissible data choice recovers its source figure`,()=>{
  for(let sample=0;sample<3;sample++){
  const v=randomVertices(p,crossed),q=G.quantities(p,crossed,v),ids=admissibleIds(p,q);
  for(const choice of G.combinations(ids,p.dof)){
   const given=q.map((x,i)=>choice.includes(i)?x:null),r=G.solve(p,crossed,given);
   assert(r.ok,`${choice}: ${r.error}`);
   const match=r.solutions.some(s=>s.quantities.every((x,i)=>(!Number.isFinite(x)&&x===q[i])||(Number.isFinite(x)&&Math.abs(x-q[i])<1e-9*Math.max(1,Math.abs(x),Math.abs(q[i])))));
   assert(match,`${choice}: source not recovered; ${JSON.stringify(r.solutions.map(s=>s.quantities))} vs ${q}`);
   for(const s of r.solutions)for(const i of choice)close(s.quantities[i],q[i],2e-7);
  }
  }
 });
}
for(const p of G.patterns)for(const crossed of [false,true]){
 if(crossed&&!p.crossable)continue;
 test(`${p.name}${crossed?' crossed':''}: displayed identities`,()=>{
  for(let n=0;n<12;n++){
   const v=randomVertices(p,crossed),s=G.solve(p,crossed,[...v,null,null,null]).solutions[0];
   for(const identity of G.identities(p,crossed)){const r=identity.check(s);assert(Math.abs(r)<2e-7,`${identity.text}: residual ${r}`);}
  }
 });
}
test('disk drawing independently measures every finite side and vertex',()=>{
 for(const p of G.patterns)for(const crossed of [false,true]){
  if(crossed&&!p.crossable)continue;
  for(let sample=0;sample<5;sample++){
   const v=randomVertices(p,crossed),f=G.figure({pattern:p,crossed,vertices:v});
   for(let k=0;k<3;k++)if(p.types[k]==='U')close(Math.acosh(Math.abs(f.G[pairs[k][0]][pairs[k][1]])),v[k]);
   for(const side of f.sides)if(Number.isFinite(side.length)){
    const a=side.a,b=side.b,rr=x=>x.x*x.x+x.y*x.y,d2=(a.x-b.x)**2+(a.y-b.y)**2;
    const measured=Math.acosh(1+2*d2/((1-rr(a))*(1-rr(b))));
    close(measured,Math.abs(side.length),2e-7);
   }
   for(let k=0;k<3;k++)if(p.types[k]==='I')close(Math.hypot(f.points[k].x,f.points[k].y),1);
  }
 }
});
test('crossed figures really cross and plain right hexagons do not',()=>{
 for(const name of ['VVU','VIU','IIU','VUU','IUU','UUU']){
  const p=G.patterns.find(p=>p.name===name);
  let f;for(let n=0;n<1000;n++){const v=randomVertices(p,true),candidate=G.figure({pattern:p,crossed:true,vertices:v});if(candidate.crossings.some(Boolean)){f=candidate;break;}}
  assert(f,`${name} crossed has no crossing`);
 }
 for(let n=0;n<30;n++){
  const v=randomVertices(G.patterns.find(p=>p.name==='UUU'),true),f=G.figure({pattern:'UUU',crossed:true,vertices:v});
  assert.equal(f.crossings.filter(Boolean).length,1,'nested crossed hexagon has one separated pair');
  const plain=G.figure({pattern:'UUU',crossed:false,vertices:randomVertices(G.patterns.find(p=>p.name==='UUU'),false)});assert(plain.crossings.every(x=>!x));
 }
});
test('SSA triangle has exactly two solutions',()=>{
 const given=[0.20862519389205153,null,null,3.045275084261632,3.997725940251467,null],r=G.solve('VVV',false,given);
 assert(r.ok);assert.equal(r.solutions.length,2);close(r.solutions[0].quantities[5],3.4600693497242895,2e-7);close(r.solutions[1].quantities[5],1.0231053579957734,2e-7);
});
test('impossible and degenerate data produce useful messages',()=>{
 let r=G.solve('VVV',false,[2,1,1,null,null,null]);assert(!r.ok&&r.error.includes('angle sum'));
 r=G.solve('VVV',false,[0,1,1,null,null,null]);assert(!r.ok&&r.error.includes('strictly between'));
 r=G.solve('IUU',true,[0,1,1,null,null,null]);assert(!r.ok&&r.error.includes('det G'));
 r=G.solve('UUU',false,[1,null,null,null,null,null]);assert(!r.ok&&r.error.includes('exactly 3'));
 r=G.solve('VVV',false,[null,null,null,.1,.1,5]);assert(!r.ok);
});
test('JSON round trip keeps pattern, variant, and given formula data',()=>{
 const state={pattern:'VUU',crossed:true,given:['pi/3','acosh(2)',null,null,'ln(2)',null]},decoded=G.parseState(G.serializeState(state));assert.deepEqual(Array.from(decoded.given),state.given);assert.equal(decoded.pattern,'VUU');assert.equal(decoded.crossed,true);
});
console.log(`\n${passed} passed, ${failed} failed`);if(failed)process.exitCode=1;
