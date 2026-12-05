import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root=path.dirname(fileURLToPath(import.meta.url));
const html=fs.readFileSync(path.join(root,'app.html'),'utf8');
function extract(begin,end){if(!html.includes(begin)||!html.includes(end))throw Error(`Missing block ${begin}`);return html.split(begin)[1].split(end)[0];}
const context={console};vm.createContext(context);
vm.runInContext(extract('// ==== GEOMETRY (pure, Node-testable) ====','// ==== END GEOMETRY ===='),context,{filename:'app.html#geometry'});
vm.runInContext(extract('// ==== EXPORT (pure, Node-testable) ====','// ==== END EXPORT ===='),context,{filename:'app.html#export'});
const H=context.HyperGeometry,C=H.C;
let passed=0,failed=0;
function test(name,fn){try{fn();passed++;console.log(`ok ${passed} - ${name}`);}catch(e){failed++;console.error(`not ok - ${name}\n  ${e.stack||e}`);}}
function close(actual,expected,eps=1e-8,msg=''){if(!(Math.abs(actual-expected)<=eps))throw Error(`${msg} expected ${expected}, got ${actual} (error ${Math.abs(actual-expected)})`);}
function assert(v,msg='assertion failed'){if(!v)throw Error(msg);}
const geo=(a,b)=>H.geodesicFromPoints(C(...a),C(...b));

// §12.1 and required harness: metric and orthogonal geodesics.
test('distance formula: d(0,tanh(1/2)) = 1',()=>close(H.dist(C(0,0),C(Math.tanh(.5),0)),1,1e-12));
test('geodesic is orthogonal to boundary and samples remain in disk',()=>{const g=geo([.2,.2],[.5,.4]);close(H.orthogonalResidual(g),0,1e-9);for(const p of H.sampleGeodesic(g,30)){assert(H.abs(p)<=1+1e-8);if(H.abs(p)>.95){const radial=H.unit(p),tangent=H.tangentAt(g,p,H.C());close(H.dot(H.perp(radial),tangent),0,1e-7);}}});
test('geodesic segment sampler has exact endpoints and hyperbolic length',()=>{const a=C(.1,.1),b=C(.35,.25),g=geo([.1,.1],[.35,.25]),s=H.geodesicSegmentSamples(g,a,b,40);close(H.abs(H.sub(s[0],a)),0,1e-9);close(H.abs(H.sub(s[s.length-1],b)),0,1e-9);let d=0;for(let i=1;i<s.length;i++)d+=H.dist(s[i-1],s[i]);close(d,H.dist(a,b),1e-8);});
test('upper half-plane conversion round trip',()=>{const p=C(.2,.3),q=H.fromUhp(H.uhp(p));close(q.x,p.x,1e-10);close(q.y,p.y,1e-10);});
// §12.2.
test('hyperbolic-circle Euclidean center/radius formulas',()=>{const c=C(.2,-.1),r=Math.log(2),rho=Math.tanh(r/2),e=H.hyperbolicCircle(c,r);close(e.center.x,c.x*(1-rho*rho)/(1-H.abs2(c)*rho*rho),1e-12);close(e.center.y,c.y*(1-rho*rho)/(1-H.abs2(c)*rho*rho),1e-12);close(e.radius,rho*(1-H.abs2(c))/(1-H.abs2(c)*rho*rho),1e-12);const left=H.sub(e.center,C(e.radius,0)),right=H.add(e.center,C(e.radius,0));close(H.dist(c,left),r,1e-8);close(H.dist(c,right),r,1e-8);});
// §12.3 pure isometry invariants.
test('polygon reflection is involutive and preserves edge lengths',()=>{const g=geo([0,-1],[0,1]),v=[C(.1,.1),C(.35,.15),C(.2,.45)],m=v.map(z=>H.reflectPoint(z,g));for(let i=0;i<3;i++){close(H.dist(v[i],v[(i+1)%3]),H.dist(m[i],m[(i+1)%3]),1e-9);const back=H.reflectPoint(m[i],g);close(back.x,v[i].x,1e-10);close(back.y,v[i].y,1e-10);}});
test('translation and rotation preserve hyperbolic distance',()=>{const g=geo([-1,0],[1,0]),a=C(.1,.2),b=C(-.1,.3),ta=H.translatePoint(a,g,.7),tb=H.translatePoint(b,g,.7);close(H.dist(a,b),H.dist(ta,tb),1e-8);const ra=H.rotatePoint(a,C(.05,.1),1.1),rb=H.rotatePoint(b,C(.05,.1),1.1);close(H.dist(a,b),H.dist(ra,rb),1e-8);});
// §12.4.
test('{7,3} reflection tessellation is regular, hyperbolic and disk-clipped',()=>{assert(H.seedTessellation(3,3,0).polygons.length===1);const t=H.seedTessellation(7,3,1);close(t.polygons.length,8);assert(t.polygons.every(p=>p.every(z=>H.abs(z)<=1+1e-8)));for(const a of H.polygonAngles(t.polygons[0]))close(a,2*Math.PI/3,1e-9);});
// §12.5.
test('ideal triangle area is exactly pi numerically (Gauss–Bonnet)',()=>close(H.polygonArea([C(1,0),C(-.5,Math.sqrt(3)/2),C(-.5,-Math.sqrt(3)/2)]),Math.PI,1e-10));
test('perpendicular geodesic tangents measure 90 degrees',()=>{const a=geo([-1,0],[1,0]),b=geo([0,-1],[0,1]),p=C(),t1=H.tangentAt(a,p,C(1,0)),t2=H.tangentAt(b,p,C(0,1));close(Math.abs(H.dot(t1,t2))/(H.abs(t1)*H.abs(t2)),0,1e-12);});
// §12.6. The prompt's |ln CR| identity is mathematically incorrect; see report.
test('common perpendicular: 90° at both feet and cross-ratio distance',()=>{const g=geo([.2,.2],[.5,.4]),h=geo([-.4,.2],[-.2,.7]),cp=H.commonPerpendicular(g,h);assert(cp.kind==='ultraparallel');for(const [line,p]of[[g,cp.feet[0]],[h,cp.feet[1]]]){const t=H.tangentAt(line,p,H.add(p,C(.001,0))),q=H.tangentAt(cp.geodesic,p,H.add(p,C(0,.001)));close(Math.abs(H.dot(t,q))/(H.abs(t)*H.abs(q)),0,1e-7);}close(H.dist(cp.feet[0],cp.feet[1]),cp.distance,1e-9);close(cp.distance,H.crossRatioDistance(g,h),1e-8);});
test('common perpendicular can be a diameter',()=>{const g=geo([0,-1],[0,1]),h=geo([.5,Math.sqrt(.75)],[.5,-Math.sqrt(.75)]),cp=H.commonPerpendicular(g,h);assert(cp.geodesic.diameter,'expected diameter');close(cp.distance,Math.log(Math.sqrt(3)),1e-8);close(cp.distance,H.crossRatioDistance(g,h),1e-8);});
test('intersecting and asymptotic geodesics report zero/no common perpendicular',()=>{const a=geo([-1,0],[1,0]);for(const [b,kind]of[[geo([0,-1],[0,1]),'intersecting'],[geo([-1,0],[0,1]),'asymptotic']]){const cp=H.commonPerpendicular(a,b);assert(cp.kind===kind,cp.kind);assert(cp.distance===0);assert(cp.geodesic===null);assert(/No common perpendicular/i.test(cp.reason));}});
test('point projection is orthogonal to the geodesic',()=>{const g=geo([-1,0],[1,0]),p=C(.35,.27),d=H.pointToGeodesic(p,g),footgeo=H.geodesicFromPoints(p,d.foot),t=H.tangentAt(g,d.foot,C(.1,0)),q=H.tangentAt(footgeo,d.foot,p);close(Math.abs(H.dot(t,q))/(H.abs(t)*H.abs(q)),0,1e-8);close(d.distance,H.dist(p,d.foot),1e-10);});
// §12.7.
test('hypercycle at ln(2): both branches have constant point-to-geodesic distance',()=>{const g=geo([-1,0],[1,0]),hc=H.hypercycle(g,Math.log(2)),branches=H.sampleHypercycle(hc,30);assert(branches.length===2);for(const b of branches)for(const p of b.slice(1,-1))close(H.pointToGeodesic(p,g).distance,Math.log(2),1e-8);});
// §12.8.
test('horocycle is tangent to the boundary at chosen ideal point',()=>{const xi=C(Math.cos(.7),Math.sin(.7)),p=C(.2,.3),h=H.horocycle(xi,p);close(H.abs(h.center)+h.radius,1,1e-10);close(H.abs(H.sub(xi,h.center)),h.radius,1e-10);close(H.dot(H.unit(h.center),xi),1,1e-10);});
// §12.9 and parser requirements.
test('ln(2) remains symbolic, pretty-prints, evaluates and exports exactly',()=>{const e=H.parseExpr('ln(2)');assert(e.k==='fn');assert(H.pretty(e)==='ln 2');close(H.evalExpr(e),Math.log(2),1e-14);assert(H.latex(e).includes('\\ln(2)'),H.latex(e));const round=JSON.parse(JSON.stringify(e));assert(JSON.stringify(round)===JSON.stringify(e));assert(H.pretty(round)==='ln 2');assert(context.tikzDocument([{kind:'circle',center:C(),radiusTex:H.latex(e),comment:'ln circle'}]).includes('\\ln(2)'));});
test('rationals use exact BigInt arithmetic and grammar evaluates',()=>{const e=H.parseExpr('3/4+1/4');assert(e.k==='rat'&&e.n==='1'&&e.d==='1');close(H.evalExpr(H.parseExpr('sqrt(4)+log(8,2)+sinh(0)^2')),5);close(H.evalExpr(H.parseExpr('atanh(1/2)')),Math.atanh(.5));assert(H.pretty(H.parseExpr('e')).trim()==='e');});
// §12.11 scene round-trip including exact expressions and dependencies.
test('JSON scene save/load reproduces objects and symbolic quantities exactly',()=>{const scene={version:1,name:'round trip',nextId:3,objects:[{id:'o1',type:'point',label:'$A_1$',visible:true,layer:'Layer 1',style:'main',parents:[],x:H.parseExpr('1/4'),y:H.parseExpr('sqrt(1/16)')},{id:'o2',type:'circle',label:'c',visible:true,layer:'Layer 1',style:'accent',parents:['o1'],mode:'radius',radius:H.parseExpr('ln(2)')}],layers:[{name:'Layer 1',visible:true,locked:false}],styles:{main:{color:'#000',width:1,dash:''}},view:{model:'disk',cx:0,cy:0,scale:300}};const loaded=JSON.parse(JSON.stringify(scene));assert(JSON.stringify(loaded)===JSON.stringify(scene));assert(H.pretty(loaded.objects[1].radius)==='ln 2');});
// §12.10: every semantic macro appears and the same document is compiled below.
let tex='';
test('TikZ export contains preamble and all semantic object macros',()=>{const g=geo([-.8,-.2],[.4,.8]),hc=H.hypercycle(g,Math.log(2)),hor=H.horocycle(C(1,0),C(.2,.2)),items=[{kind:'point',point:C(),comment:'origin'},{kind:'geodesic',geo:g,comment:'geodesic'},{kind:'circle',center:C(.1,.1),radiusTex:'\\ln(2)',radiusPGF:'ln(2)',measureTex:'radius = \\ln(2)',comment:'circle'},{kind:'polygon',points:[C(),C(.3,0),C(.1,.3)],comment:'polygon'},{kind:'hypercycle',circles:hc.branches,comment:'hypercycle'},{kind:'horocycle',xi:hor.xi,point:C(.2,.2),comment:'horocycle'},{kind:'path',points:[C(),C(.1,.1),C(.2,.2)],comment:'arc'},{kind:'label',point:C(),text:'$A_1$',comment:'label'}];tex=context.tikzDocument(items);for(const macro of['hypPoint','hypGeodesic','hypCircle','hypPolygon','hypHypercycle','hypHorocycle','hypArc','hypLabel'])assert(tex.includes('\\newcommand{\\'+macro+'}'),macro);for(const p of tex.matchAll(/\((-?\d+\.\d{6}),(-?\d+\.\d{6})\)/g))assert(p[0].length>8);fs.mkdirSync(path.join(root,'.scratch'),{recursive:true});fs.writeFileSync(path.join(root,'.scratch','hyperdraw-export.tex'),tex);});
// Round 2: labels (naming sequence, offsets, loaded labels preserved).
test('default point naming is A..Z, then A_1.. and skips names already in use',()=>{
 const seq=context.pointLabelNameSequence(29,[]);
 if(seq.join(',')!=='A,B,C,D,E,F,G,H,I,J,K,L,M,N,O,P,Q,R,S,T,U,V,W,X,Y,Z,A_1,B_1,C_1')throw Error('sequence: '+seq.join(','));
 const skipped=context.pointLabelNameSequence(4,['A','B_1','D']);
 if(skipped.join(',')!=='B,C,E,F')throw Error('skip rule: '+skipped.join(','));
 if(context.pointLabelNameSequence(1,['$A$','$A_{1}$','$B$'])[0]!=='C')throw Error('subscripted/dollar labels not recognised as in use');
});
test('labels have an offset direction and anchor in TikZ (no bare overlapping node)',()=>{
 const p=context.tikzLabelPlacement({angle:-Math.PI/4,dist:14},'disk');  // up-right
 if(p.anchor!=='south west'||p.direction!=='45.00'||p.shift!=='14.0000')throw Error('placement '+JSON.stringify(p));
 const up=context.tikzLabelPlacement({angle:-Math.PI/2,dist:10},'disk');  // above
 if(up.anchor!=='south')throw Error('label above a point should anchor south: '+JSON.stringify(up));
 const custom=context.tikzLabelPlacement({angle:Math.PI/6,dist:9},'disk'); // screen down-right -> label above-right
 if(custom.anchor!=='north west'||custom.direction!=='-30.00'||custom.shift!=='9.0000')throw Error('stored direction: '+JSON.stringify(custom));
 const doc=context.tikzDocument([{id:'o1',kind:'point',point:C(0,0)},{id:'o1-label',kind:'label',point:C(0,0),text:'$A_1$',...(context.tikzLabelPlacement({angle:-Math.PI/4,dist:14},'disk'))}]);
 if(!doc.includes('\\hypLabelD[]{0.000000}{0.000000}{south west}{$A_1$}{45.00}{14.0000}'))throw Error('offset label macro missing:'+doc.slice(doc.indexOf('o1-label')).slice(0,250));
 if(doc.includes(' at (0.000000,0.000000) {$A_1$}'))throw Error('label emitted without offset');
 if(!doc.includes('anchor=#4'))throw Error('label macro lacks an anchor key');
 const plain=context.tikzDocument([{id:'o1-label',kind:'label',point:C(0,0),text:'$A_1$',anchor:'west'}]);
 if(!plain.includes('\\hypLabelA[]{0.000000}{0.000000}{west}{$A_1$}'))throw Error('anchored label macro missing');
});
test('subscript label A_1 survives JSON with its offset and exports as $A_1$',()=>{
 const o={id:'o1',type:'point',label:'A_1',labelOffset:{angle:-Math.PI/4,dist:14}};
 const back=JSON.parse(JSON.stringify(o));
 assert(back.label==='A_1'&&back.labelOffset.angle===o.labelOffset.angle&&back.labelOffset.dist===14);
 const doc=context.tikzDocument([{id:'o1-label',kind:'label',point:C(0,0),text:'$A_1$',...context.tikzLabelPlacement(o.labelOffset)}]);
 if(!doc.includes('{$A_1$}'))throw Error('label text not exported as a formula');
});
test('non-point objects carry an empty default label and no label in TikZ',()=>{
 const ui=html.slice(html.indexOf('<script>')+8,html.lastIndexOf('</script>'));
 const src=ui.slice(ui.indexOf('function newObject('),ui.indexOf('function addObject('));
 const m=/label=type==='point'\?(.+?):(''|"[^"]*")/.exec(src);
 assert(m,'newObject label rule not found');
 assert(m[2]==="''",'non-point default label is '+m[2]);
 assert(m[1].includes('pointLabelNameSequence'),'point default must use the naming sequence');
 const ctx={state:{nextId:1,activeLayer:'L',objects:[]},pointLabelNameSequence:()=>['A'],isPlaceholderLabel:()=>false};
 vm.createContext(ctx);vm.runInContext(src+'\nglobalThis.make=function(t){return newObject(t)};',ctx);
 for(const type of['geodesic','circle','hypercycle','horocycle','polygon','measure','arc','commonPerp','tessellation','fundamental','image']){const o=ctx.make(type);if(o.label!=='')throw Error(type+' got label '+JSON.stringify(o.label));}
 if(ctx.make('point').label!=='A')throw Error('point label');
 const doc=context.tikzDocument([{id:'g1',kind:'geodesic',geo:H.geodesicFromPoints(C(-.5,0),C(.5,0))},{id:'c1',kind:'circle',center:C(.1,.1),radiusTex:'1',radiusPGF:'1'},{id:'o1',kind:'point',point:C(0,0)},{id:'o1-label',kind:'label',point:C(0,0),text:'$A$',...context.tikzLabelPlacement({angle:-Math.PI/4,dist:14})}]);
 const body=doc.slice(doc.indexOf('begin{tikzpicture}')).split('\n').filter(l=>/^\\hypLabel/.test(l));
 if(body.length!==1||!body[0].includes('{$A$}'))throw Error('TikZ label calls: '+JSON.stringify(body));
});
// Round 3: mouse quantities are decimals; typed formulas stay exact.
test('numeric nodes evaluate, print and export as decimals; typed rationals stay exact',()=>{
 const n=H.Num(0.5677055116034047);
 assert(H.isNumericExpr(n)&&n.k==='num','numeric node kind');
 close(H.evalExpr(n),0.5677055116034047,1e-16);
 assert(H.pretty(n)==='0.5677055116034047','pretty '+H.pretty(n));
 assert(/^0\.567705512$/.test(H.latex(n)),'latex '+H.latex(n));
 assert(context.pgfExpression(n)==='0.5677055116034047','pgf '+context.pgfExpression(n));
 const back=JSON.parse(JSON.stringify(n));assert(back.k==='num'&&back.v===n.v,'JSON round trip');
 const q=H.parseExpr('3/4');assert(q.k==='rat'&&q.n==='3'&&q.d==='4','typed 3/4 must stay a rational');
 assert(H.latex(q)==='\\frac{3}{4}','typed latex '+H.latex(q));
 assert(H.pretty(H.parseExpr('ln(2)'))==='ln 2','typed symbolic value changed');
 const doc=context.tikzDocument([{kind:'circle',center:C(),radiusTex:H.latex(n),radiusPGF:context.pgfExpression(n)},{kind:'circle',center:C(.1,0),radiusTex:H.latex(q),radiusPGF:context.pgfExpression(q)}]);
 if(!doc.includes('{0.5677055116034047}'))throw Error('decimal circle missing');
 if(!doc.includes('{(3/4)}'))throw Error('exact circle missing');
 if(/\\d{12,}\/\\d{12,}/.test(doc))throw Error('huge rational leaked into TikZ');
});
test('the tool hint has a single home: the status bar',()=>{
 if(/id="hint"/.test(html))throw Error('floating hint element still present');
 if(/\$\('hint'\)/.test(html))throw Error('floating hint still updated');
 if(!/message\(HINTS\[t\]/.test(html))throw Error('status-bar hint not wired');
});
// Round 4: fixed Tool options/Selection over an accessible tab strip.
test('right panel has fixed Tool options and Selection over four accessible tabs',()=>{
 const ids=['quantity','circleMode','measureMode','inspector','layers','styles','objectList','snapToggle','gridSelect','gridStep','angleSnap','decimals','styleSelect','styleColor','styleWidth','styleDash','addLayer'];
 for(const id of ids)if(!html.includes(`id="${id}"`))throw Error('missing control #'+id);
 for(const t of['layers','styles','objects','settings'])if(!html.includes(`id="tab-${t}"`)||!html.includes(`data-tab="${t}"`))throw Error('missing tab '+t);
 if(!/role="tablist"/.test(html))throw Error('tab strip lacks role=tablist');
 if(!/id="toolOptionsTitle"/.test(html)||!/id="selectionTitle"/.test(html))throw Error('fixed sections missing');
 const stripStart=html.indexOf('class="tabstrip"'),fixed=html.indexOf('class="side-fixed"');
 if(fixed<0||fixed>stripStart)throw Error('fixed sections must precede the tab strip');
 if(!/\$\('snapToggle'\)/.test(html))throw Error('settings handlers missing');
 if(!/function showTab\(/.test(html)||!/ArrowRight/.test(html))throw Error('keyboard tab navigation missing');
});
// Round 5: menus + switches in the top bar.
test('top bar has File/Export menus, model switch, icon actions and a scene bar',()=>{
 for(const id of['menuBtn-file','menuBtn-export','menuList-file','menuList-export','newBtn','openBtn','saveBtn','tikzBtn','svgBtn','pdfBtn','modelDisk','modelHalf','undoBtn','redoBtn','fitBtn','themeBtn','sceneName','dirtyDot'])if(!html.includes(`id="${id}"`))throw Error('missing #'+id);
 if(!/aria-haspopup="menu"/.test(html)||!/role="menu"/.test(html)||!/role="menuitem"/.test(html))throw Error('menu ARIA missing');
 for(const k of['Ctrl+N','Ctrl+O','Ctrl+S','Ctrl+P'])if(!html.includes('>'+k+'<'))throw Error('shortcut not shown: '+k);
 if(!/aria-pressed="true"[^>]*title="Poincaré disk/.test(html))throw Error('model switch initial state');
 if(!/function sceneFileName\(/.test(html)||!/dirtyDot/.test(html))throw Error('scene name/dirty marker wiring');
 if(!/data-tip="Zoom to fit" data-shortcut="Ctrl\+0"/.test(html))throw Error('icon tooltip data missing');
 const ui=html.slice(html.indexOf('<script>')+8,html.lastIndexOf('</script>'));
 const snap=ui.slice(ui.indexOf('function snapshot(){'),ui.indexOf('\n',ui.indexOf('function snapshot(){')));
 if(!/dirty/.test(snap))throw Error('undo snapshot must not depend on the dirty flag');
});
// Round 6: Klein (projective) view.
test('Klein maps round-trip and put ideal points on the circle',()=>{
 let worst=0;for(let i=0;i<500;i++){const r=.998*Math.sqrt(i/500),a=2.399*i;const z=C(r*Math.cos(a),r*Math.sin(a)),b=H.fromKlein(H.klein(z));worst=Math.max(worst,Math.abs(b.x-z.x),Math.abs(b.y-z.y));}
 close(worst,0,1e-12);
 close(H.abs(H.klein(C(Math.cos(.7),Math.sin(.7)))),1,1e-12);
});
test('a geodesic is a straight line in Klein: sampled images are collinear',()=>{
 const g=geo([.2,.2],[.5,.4]),pts=H.sampleGeodesic(g,80).map(z=>H.klein(z)),a=pts[0],b=pts[pts.length-1];
 let worst=0;for(const q of pts)worst=Math.max(worst,Math.abs((b.x-a.x)*(q.y-a.y)-(b.y-a.y)*(q.x-a.x))/Math.hypot(b.x-a.x,b.y-a.y));
 close(worst,0,1e-10);
 // Endpoints in Klein are the ideal endpoints: the same chord.
 const K=g.endpoints.map(z=>H.klein(z));close(K[0].x,a.x,1e-12);close(K[1].y,b.y,1e-12);
});
test('hyperbolic measurements do not depend on the view (disk vs Klein)',()=>{
 const a=C(-.4,.1),b=C(.5,.3),c=C(.1,-.45),g=H.geodesicFromPoints(a,b);
 const dist=H.dist(a,b),area=H.polygonArea([a,b,c]),p2g=H.pointToGeodesic(c,g).distance,dgg=H.commonPerpendicular(g,H.geodesicFromPoints(C(-.6,-.1),C(-.3,.6))).distance;
 // Same quantities recomputed after mapping to Klein and back with the inverse map.
 const back=z=>H.fromKlein(H.klein(z));
 close(H.dist(back(a),back(b)),dist,1e-10);close(H.polygonArea([a,b,c].map(back)),area,1e-9);close(H.pointToGeodesic(back(c),H.geodesicFromPoints(back(a),back(b))).distance,p2g,1e-9);close(H.commonPerpendicular(H.geodesicFromPoints(back(a),back(b)),H.geodesicFromPoints(back(C(-.6,-.1)),back(C(-.3,.6)))).distance,dgg,1e-8);
});
test('Klein TikZ export uses a straight draw and a % Klein model comment',()=>{
 const doc=context.tikzDocument([{id:'g',kind:'geodesic',geo:H.geodesicFromPoints(C(-.5,0),C(.5,.3)),comment:'g'}],'klein');
 if(!doc.includes('% Klein model'))throw Error('no Klein comment');
 if(!/^\\draw\[hypGeodesicStyle[^\]]*\] \(-?\d+\.\d{6},-?\d+\.\d{6}\)--\(-?\d+\.\d{6},-?\d+\.\d{6}\);$/m.test(doc))throw Error('geodesic is not a straight draw');
 if(doc.includes('\\hypGeodesic[]'))throw Error('arc macro used in Klein');
});
const latexCheck=spawnSync('sh',['-c','command -v pdflatex'],{encoding:'utf8'});
if(latexCheck.status===0)test('exported TikZ compiles with pdflatex',()=>{const out=spawnSync('pdflatex',['-interaction=nonstopmode','-halt-on-error','hyperdraw-export.tex'],{cwd:path.join(root,'.scratch'),encoding:'utf8',timeout:120000});if(out.status!==0)throw Error((out.stdout||'')+'\n'+(out.stderr||''));assert(fs.statSync(path.join(root,'.scratch','hyperdraw-export.pdf')).size>1000);});else console.log('ok - pdflatex unavailable; TikZ compilation skipped');

console.log(`\n${passed} checks passed; ${failed} failed.`);
process.exitCode=failed?1:0;
