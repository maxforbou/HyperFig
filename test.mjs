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
const P=key=>vm.runInContext(key,context); // const bindings of the export block live in the vm, not on its global object
const PRESETS=P('STYLE_PRESETS'),KEYS=P('STYLE_KEYS'),OPTIONS=P('tikzStyleOptions'),PAINT=P('svgPaintFor'),PREAMBLE=P('tikzPreamble');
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
 // Offsets are screen pixels; TikZ takes a physical length (1 px at 100% zoom = 0.75 pt, less the anchor radius).
 if(p.anchor!=='south west'||p.direction!=='45.00'||p.shift!=='6.00pt')throw Error('placement '+JSON.stringify(p));
 const up=context.tikzLabelPlacement({angle:-Math.PI/2,dist:10},'disk');  // above
 if(up.anchor!=='south')throw Error('label above a point should anchor south: '+JSON.stringify(up));
 const custom=context.tikzLabelPlacement({angle:Math.PI/6,dist:9},'disk'); // screen down-right -> label above-right
 if(custom.anchor!=='north west'||custom.direction!=='-30.00'||custom.shift!=='2.25pt')throw Error('stored direction: '+JSON.stringify(custom));
 if(!/pt$/.test(p.shift)||/,/.test(p.shift))throw Error('label shift must be a single TikZ length: '+p.shift);
 const doc=context.tikzDocument([{id:'o1',kind:'point',point:C(0,0)},{id:'o1-label',kind:'label',point:C(0,0),text:'$A_1$',...(context.tikzLabelPlacement({angle:-Math.PI/4,dist:14},'disk'))}]);
 if(!doc.includes('\\hypLabelD[]{0.000000}{0.000000}{south west}{$A_1$}{45.00}{6.00pt}'))throw Error('offset label macro missing:'+doc.slice(doc.indexOf('o1-label')).slice(0,250));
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
// Shared by the pure checks below and the browser runs, so the TikZ files they write compile too.
context.tikzDocument=vm.runInContext('tikzDocument',context);
const latexCheck=spawnSync('sh',['-c','command -v pdflatex'],{encoding:'utf8'});
// Compiles one exported document and checks it really built: exit 0, no "!" errors in the log, and a page
// the size of the picture (not an overfull page from a unit mistake).
function compileTikZ(name,tex){const dir=path.join(root,'.scratch');fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,name+'.tex'),tex);
 const pdf=path.join(dir,name+'.pdf'),log=path.join(dir,name+'.log');for(const f of[pdf,log])if(fs.existsSync(f))fs.unlinkSync(f);
 const out=spawnSync('pdflatex',['-interaction=nonstopmode','-halt-on-error',name+'.tex'],{cwd:dir,encoding:'utf8',timeout:120000});
 assert(fs.existsSync(log),'no log written: '+(out.stdout||'')+(out.stderr||''));
 const text=fs.readFileSync(log,'utf8'),errors=text.split('\n').filter(l=>l.startsWith('!'));
 if(out.status!==0||errors.length)throw Error(`${name}: pdflatex exit ${out.status}\n${errors.slice(0,4).join('\n')}`);
 assert(fs.statSync(pdf).size>1000,`${name}: PDF too small`);
 const info=spawnSync('pdfinfo',[pdf],{encoding:'utf8'});const m=/Page size:\s+([\d.]+) x ([\d.]+) pts/.exec(info.stdout||'');
 assert(m,`${name}: no page size in pdfinfo`);const [w,h]=[Number(m[1]),Number(m[2])];
 assert(w<220&&h<220,`${name}: page ${w}x${h} pt is larger than the 6 cm disk plus border`);
 return{w,h};}
// Round 10: a named style a \node takes must colour its text, never draw a frame around it.
const TIKZSET_RE=/\\tikzset\{([^/}]+)\/\.style=\{([^}]*)\}\}/g;
function nodeStyleText(tex,key){for(const m of tex.matchAll(TIKZSET_RE))if(m[1]===key)return m[2];return null;}
function assertNoNodeFrames(tex){const problems=[];
 for(const m of tex.matchAll(TIKZSET_RE)){const key=m[1],body=m[2];if((key==='label'||/^hypLabel/.test(key))&&/(^|,)\s*draw\s*=/.test(body))problems.push(key+': '+m[0]);}
 for(const line of tex.split('\n')){if(/^\\hypLabel[A-D]?\[/.test(line)){const opts=line.slice(line.indexOf('[')+1,line.indexOf(']'));if(/(^|,)\s*draw\s*=/.test(opts))problems.push(line);}}
 if(problems.length)throw Error('a label style draws a frame: '+problems.join(' | '));}
if(latexCheck.status===0)test('exported TikZ compiles with pdflatex',()=>{const r=compileTikZ('hyperdraw-export',context.tikzDocument([{id:'g',kind:'geodesic',geo:H.geodesicFromPoints(C(-.5,0),C(.5,.3)),comment:'g',styleName:'main'}],'disk','paper'));});
else console.log('ok - pdflatex unavailable; TikZ compilation skipped');

// ---- Round 6: style presets, per-object overrides, the canvas context menu ----
test('no preset draws a frame around a label: node styles set text=, never draw=',()=>{for(const name of P('PRESET_NAMES')){const doc=PREAMBLE(name);assertNoNodeFrames(doc);const t=nodeStyleText(doc,'label');assert(t!==null&&/text=/.test(t)&&!/draw/.test(t),`${name} label style: ${t}`);}const doc=context.tikzDocument([{id:'l',kind:'label',styleName:'label',style:'label',point:C(0,0),text:'$A$'}],'disk','colour');assertNoNodeFrames(doc);const l=doc.split('\n').find(l=>/^\\hypLabel/.test(l));assert(l&&!/draw=/.test(l),'label item carries a stroke: '+l);});
test('style presets are complete stylesheets and the preset drives the TikZ style keys',()=>{
 for(const name of P('PRESET_NAMES')){const p=PRESETS[name];for(const key of KEYS){const s=p.styles[key];assert(s&&s.color&&Number(s.width)>0,`${name}.${key} incomplete`);}assert(p.palette.length>=4,`${name} palette`);}
 const paper=PREAMBLE('paper'),lecture=PREAMBLE('lecture');
 assert(paper!==lecture,'preset must change the preamble');
 assert(/hypGeodesicStyle\/\.style=\{draw=black,line width=1\.60pt\}/.test(lecture),lecture.split('\n').find(l=>/hypGeodesicStyle/.test(l)));
 assert(/hypHypercycleStyle\/\.style=\{draw=\{rgb,255:red,192;green,16;blue,42\},line width=2\.20pt\}/.test(lecture),'lecture accent colour: '+lecture.split('\n').filter(l=>l.startsWith('\\tikzset{hypHypercycleStyle')));
 assert(paper.includes('% Preset Paper'),'preset named in the preamble');
 const doc=context.tikzDocument([{id:'g',kind:'geodesic',geo:H.geodesicFromPoints(C(-.5,0),C(.5,.3)),comment:'g',styleName:'main'}],'disk','lecture');
 assert(/^\\hyp(Geodesic|Diameter)\[main\]\{/.test(doc.split('\n').find(l=>/^\\hyp/.test(l))),'geodesic keeps its semantic style key when nothing is overridden: '+doc.split('\n').filter(l=>/^\\hyp/.test(l)).join(' | '));
 assert(/\\hyp(Geodesic|Diameter)\[main\]\{/.test(doc),'geodesic keeps its semantic style key when nothing is overridden: '+doc.split('\n').filter(l=>/^\\hyp/.test(l)).join(' | '));
});
test('an override reaches the TikZ options, the SVG paint and the style comment, and reset removes it',()=>{
 const it={id:'g',kind:'geodesic',geo:H.geodesicFromPoints(C(-.5,0),C(.5,.3)),comment:'g',styleName:'main',override:{dash:'1.2 2',color:'#c0102a',width:1.6}};
 const doc=context.tikzDocument([it],'disk','paper');
 const line=doc.split('\n').find(l=>l.startsWith('\\hypGeodesic['));
 assert(line,'geodesic line');assert(line.startsWith('\\hypGeodesic[main,'),line);
 for(const opt of ['dotted','line width=1.60pt','hypLn'])assert(line.includes(opt),`${opt} missing from ${line}`);
 const defs=doc.split('\n').filter(l=>l.startsWith('\\definecolor'));assert(defs.includes('\\definecolor{hypLn}{RGB}{192,16,42}'),'the override colour must be defined, not emitted as a bare key: '+defs);
 assert(!/\[main,[^\]]*(palette:|-?\d\d\d\d)/.test(doc.split('\n').find(l=>l.startsWith('\\hypGeodesic['))),'a palette slot leaked into the options');
 assert(/^% override: dash=1\.2 2, color=#c0102a, width=1\.6 \(style main\)$/m.test(doc),'override comment');
 const paint=PAINT(PRESETS.paper,'main',it.override);
 close(paint['stroke-width'],1.6);assert(paint['stroke-dasharray']==='1.2 2');assert(paint.stroke==='#c0102a',paint.stroke);
 const plain=PAINT(PRESETS.paper,'main',{});
 assert(plain['stroke-dasharray']==='none','reset means the style value');close(plain['stroke-width'],.6);
 const resetDoc=context.tikzDocument([{...it,override:{}}],'disk','paper').split('\n').find(l=>l.startsWith('\\hypGeodesic['));
 assert(/^\\hypGeodesic\[main\]/.test(resetDoc),resetDoc);
});
test('override options reset the preset first so a dash override is not shadowed by the style key',()=>{
 const style={styles:{main:{color:'#000000',width:.6,dash:'5 3',fill:'none',fillOpacity:.1,pointSize:3,pointShape:'disk',labelSize:13,labelVisible:true}},palette:['#000000','#ff0000']};
 assert(JSON.stringify(OPTIONS({kind:'geodesic',styleName:'main',override:{dash:'1.2 2'}},style))===JSON.stringify(['dotted']));
 assert(JSON.stringify(OPTIONS({kind:'geodesic',styleName:'main',override:{}},style))===JSON.stringify([]),'no override, no options');
 assert(JSON.stringify(OPTIONS({kind:'geodesic',styleName:'main',override:{dash:'5 3'}},style))===JSON.stringify(['dashed']),'an override naming the same dash as the style is still a real override (the style option does not exist without it)');
 assert(JSON.stringify(OPTIONS({kind:'polygon',styleName:'main',override:{fill:'light',fillOpacity:.2}},style))===JSON.stringify(['fill=blue!12','fill opacity=0.20']),JSON.stringify(OPTIONS({kind:'polygon',styleName:'main',override:{fill:'light',fillOpacity:.2}},style)));
 assert(JSON.stringify(OPTIONS({kind:'point',styleName:'main',override:{fill:'light'}},style))===JSON.stringify([]),'points are filled by their macro, not by a fill option');
});
// ---- Round 8: the export of a real scene compiles, and right-click finds curves between sample vertices ----
// A scene with two labelled points, a geodesic (with a colour, width and dotted override) and a circle with an
// exact radius, exported from the running app.
const buildRound8Scene=async(page)=>page.evaluate(()=>{const fr=window.HyperDraw;
 const A=fr.constructPoint(H.C(-.4,.2)),B=fr.constructPoint(H.C(.4,-.2));const g=fr.newObject('geodesic',{parents:[A.id,B.id]});
 const c=fr.newObject('circle',{parents:[A.id],mode:'radius',radius:H.parseExpr('ln(2)')});
 fr.setOverride([g.id],'color','#c0102a');fr.setOverride([g.id],'width',1.6);fr.setOverride([g.id],'dash','1.2 2');
 fr.selected=new Set();fr.commit();return{A:A.id,B:B.id,g:g.id,c:c.id};});
const playwright=fs.existsSync(path.join(root,'.scratch','node','bin','node'))&&fs.existsSync(path.join(root,'.scratch','browser','node_modules','playwright'))?path.join(root,'.scratch','browser','node_modules','playwright','index.mjs'):null;
if(!playwright)console.log('ok - browser checks skipped (no Playwright in .scratch)');
else{
 const launch=async()=>{const {chromium}=await import(playwright);
  // The browsers and the platform override live in .scratch beside the package.
  if(!process.env.PLAYWRIGHT_BROWSERS_PATH)process.env.PLAYWRIGHT_BROWSERS_PATH=path.resolve(root,'.scratch','pw-browsers');
  if(!process.env.PLAYWRIGHT_HOST_PLATFORM_OVERRIDE)process.env.PLAYWRIGHT_HOST_PLATFORM_OVERRIDE='ubuntu24.04-x64';const browser=await chromium.launch({args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:800,height:600}});const errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto('file://'+path.join(root,'app.html'));await page.waitForTimeout(500);await page.evaluate(()=>{window.HyperDraw&&window.HyperDraw.syncUI();});
  return{browser,page,errors};};
 const scene=async page=>page.evaluate(()=>{const fr=window.HyperDraw;const A=fr.constructPoint(H.C(-.3,.2)),B=fr.constructPoint(H.C(.4,-.1)),K=fr.constructPoint(H.C(.1,.4));const g=fr.newObject('geodesic',{parents:[A.id,B.id]});const poly=fr.newObject('polygon',{parents:[A.id,B.id,K.id]});fr.selected=new Set([g.id]);fr.commit();return{geodesic:g.id,polygon:poly.id};});
 for(const name of ['switching the preset in the Styles tab changes the exported TikZ style lines','an override survives save/load and shows in TikZ and SVG, reset removes it','a selection of several objects takes one override edit','right-click ▸ Dash ▸ dotted on a geodesic shows in SVG and TikZ, and undo restores it']){
  test(name,async()=>{
   const {browser,page,errors}=await launch();
   try{const ids=await scene(page);
    if(/^switching/.test(name)){await page.click('#tab-styles');const first=await page.evaluate(()=>window.HyperDraw.exportTikZ());await page.click('.preset[data-preset="lecture"]');await page.waitForTimeout(150);
     const second=await page.evaluate(()=>window.HyperDraw.exportTikZ());
     assert(first!==second,'export identical after the preset switch');
     const geoL=t=>t.split('\n').find(l=>/^\\tikzset\{hypGeodesicStyle/.test(l));
     assert(geoL(first)!==geoL(second),geoL(first)+' vs '+geoL(second));assert(page.url()!==null);}
    else if(/^an override survives/.test(name)){await page.evaluate(({ids})=>{const fr=window.HyperDraw;fr.setOverride([ids.geodesic],'dash','1.2 2');fr.setOverride([ids.geodesic],'color','#c0102a');}, {ids});
     await page.waitForTimeout(150);
     const tikz=await page.evaluate(()=>window.HyperDraw.exportTikZ());const line=tikz.split('\n').find(l=>/^\\hypGeodesic\[/.test(l));
     assert(/dotted/.test(line)&&/hypLn/.test(line),line);
     assert(tikz.split('\n').includes('\\definecolor{hypLn}{RGB}{192,16,42}'),'object colour not defined: '+tikz.split('\n').filter(l=>l.startsWith('\\definecolor')));
     const svgPaint=await page.evaluate(({ids})=>{const e=document.querySelector(`#sceneLayer [data-id="${ids.geodesic}"] path.object`);return[e.getAttribute('stroke-dasharray'),e.getAttribute('stroke')];},{ids});
     assert(svgPaint[0]==='1.2 2'&&svgPaint[1]==='#c0102a',JSON.stringify(svgPaint));
     const saved=await page.evaluate(()=>JSON.stringify(window.HyperDraw.state));const fresh=await page.evaluate(text=>{const data=JSON.parse(text);const fr=window.HyperDraw;fr.state=data;fr.syncUI();fr.updateInspector();return data.objects.find(o=>o.override).override;},saved);
     assert(fresh&&fresh.dash==='1.2 2','override lost in the scene JSON');
     await page.evaluate(({ids})=>window.HyperDraw.resetAllOverrides([ids.geodesic]),{ids});await page.waitForTimeout(150);
     const after=await page.evaluate(({ids})=>{const o=window.HyperDraw.state.objects.find(x=>x.id===ids.geodesic);return{tikz:window.HyperDraw.exportTikZ().split('\n').find(l=>/^\\hypGeodesic\[/.test(l)),override:o.override||null};},{ids});
     assert(/^\\hypGeodesic\[main\]/.test(after.tikz),after.tikz);assert(after.override===null,'override still present');}
    else if(/^a selection/.test(name)){await page.evaluate(({ids})=>{const fr=window.HyperDraw;fr.selected=new Set([ids.geodesic,ids.polygon]);fr.render();}, {ids});await page.waitForTimeout(150);
     const panel=await page.evaluate(()=>document.getElementById('multiEdit')&&document.getElementById('multiEdit').textContent);
     assert(/2 objects selected/.test(panel||''),panel);
     await page.evaluate(({ids})=>{const fr=window.HyperDraw;fr.setOverride([ids.geodesic,ids.polygon],'width',1.6);}, {ids});await page.waitForTimeout(150);
     const both=await page.evaluate(()=>window.HyperDraw.exportTikZ().split('\n').filter(l=>/^\\hyp(Geo|Poly)/.test(l)));
     assert(both.length===2&&both.every(l=>l.includes('line width=1.60pt')),JSON.stringify(both));}
    else{const pt=await page.evaluate(({ids})=>{const fr=window.HyperDraw,Hh=window.HyperGeometry;const r=fr.resolve(ids.geodesic);const svg=document.getElementById('canvas');const vb=svg.getBoundingClientRect();const s=Hh.sampleGeodesic(r.geo);const q=s[Math.floor(s.length*.15)];const sc=fr.state.view.scale;return[Math.round(vb.left+svg.clientWidth/2+(q.x-fr.state.view.cx)*sc),Math.round(vb.top+svg.clientHeight/2-(q.y-fr.state.view.cy)*sc)];},{ids});
     // The canvas' contextmenu listener calls exactly this; headless right-clicks are unreliable, so the test calls it.
     await page.evaluate(([x,y])=>{const t=document.elementFromPoint(x,y);window.HyperDraw.openCanvasContextMenu({preventDefault(){},stopPropagation(){},clientX:x,clientY:y,target:t});},pt);await page.waitForTimeout(200);
     assert(await page.evaluate(()=>!!document.getElementById('contextMenu')),'context menu not open');
     await page.click('#contextMenu .ctx-item:has-text("Dash")');await page.waitForTimeout(150);
     await page.click('#contextMenu .ctx-item[data-ctx="2.3"]');await page.waitForTimeout(200);
     const after=await page.evaluate(({ids})=>{const fr=window.HyperDraw;const e=document.querySelector(`#sceneLayer [data-id="${ids.geodesic}"] path.object`);return{dash:e.getAttribute('stroke-dasharray'),tikz:fr.exportTikZ().split('\n').find(l=>/^\\hypGeodesic\[/.test(l)),menu:!!document.getElementById('contextMenu')};},{ids});
     assert(after.dash==='1.2 2'&&/dotted/.test(after.tikz),JSON.stringify(after));assert(!after.menu,'menu stayed open');
     await page.keyboard.press('Control+z');await page.waitForTimeout(200);
     const undone=await page.evaluate(({ids})=>{const fr=window.HyperDraw;const o=fr.state.objects.find(x=>x.id===ids.geodesic);return{o:o.override||null,tikz:fr.exportTikZ().split('\n').find(l=>/^\\hypGeodesic\[/.test(l))};},{ids});
     assert(undone.o===null&&/^\\hypGeodesic\[main\]/.test(undone.tikz),JSON.stringify(undone));}
    assert(!errors.length,errors.join(' | '));
   }finally{await browser.close();}
  });
 }
  test('the TikZ export of a real scene (points, labels, geodesic, circle, override) compiles and is disk-sized',async()=>{
   const {browser,page}=await launch();
   try{await buildRound8Scene(page);
    const tex=await page.evaluate(()=>window.HyperDraw.exportTikZ());
    assert(/\\hypPoint\[main\]/.test(tex),'points keep the main style key');
    assert(/\\hypLabelD\[label\]/.test(tex),'labels keep the label style key');
    const labels=tex.split('\n').filter(l=>l.startsWith('\\hypLabelD'));
    assert(labels.length>=2,labels.join(' | '));
    assert(labels.every(l=>l.endsWith('pt}')&&l.slice(-14).includes('{')),'label shift must be a pt length: '+labels.join(' | '));
    assert(/\\hypDiameter\[main,hypLn,line width=1\.60pt,dotted\]/.test(tex),'override options missing: '+tex.split('\n').find(l=>/^\\hypDia/.test(l)));
    assert(/\\hypCircle\[main\]\{-?\d/.test(tex)&&tex.includes('ln(2)'),'circle with its exact radius');
    assert(tex.split('\n').includes('\\definecolor{hypLn}{RGB}{192,16,42}'),'object colour not defined');
    for(const key of['main','construction','accent','measure','label'])assert(new RegExp('\\\\tikzset\\{'+key+'/\\.style=').test(tex),`style key ${key} not defined`);
    assert(!/\[[^\]]*palette:/.test(tex.split('\n').filter(l=>/^\\hyp/.test(l)).join('\n')),'a palette slot leaked into the options');
    assertNoNodeFrames(tex);
    assert(/text=/.test(nodeStyleText(tex,'label')||''),'the label style must set the text colour: '+nodeStyleText(tex,'label'));
    assert(/\\hypDiameter\[main,hypLn,line width=1\.60pt,dotted\]/.test(tex),'the dotted override must survive');
    const size=compileTikZ('hyperdraw-scene',tex);assert(size.w<220&&size.h<220,`page ${size.w}x${size.h}`);
   }finally{await browser.close();}
  });
 test('right-click on a long geodesic between two sample vertices opens its menu',async()=>{
 const {browser,page}=await launch();
 try{const info=await page.evaluate(()=>{const fr=window.HyperDraw;const A=fr.constructPoint(H.C(-.9,-.2)),B=fr.constructPoint(H.C(.9,.2));const g=fr.newObject('geodesic',{parents:[A.id,B.id]});fr.selected=new Set();fr.commit();fr.render();
  const r=fr.resolve(g.id),rect=document.getElementById('canvas').getBoundingClientRect(),svg=document.getElementById('canvas'),s=fr.state.view.scale;
  const scr=z=>{const k=fr.state.view.model==='klein'?H.klein(z):z;return{x:rect.left+svg.clientWidth/2+(k.x-fr.state.view.cx)*s,y:rect.top+svg.clientHeight/2-(k.y-fr.state.view.cy)*s};};
  const samples=H.sampleGeodesic(r.geo,20).map(scr);
  // Consecutive samples are far apart (about 1/20 of the curve); test the midpoint between each far-apart pair.
  // Near the two endpoints the labelled points win the hit, which is intended (a point on a curve takes the click).
  const mids=[];for(let i=0;i+1<samples.length;i++){const gap=Math.hypot(samples[i].x-samples[i+1].x,samples[i].y-samples[i+1].y);if(gap>5)mids.push({x:(samples[i].x+samples[i+1].x)/2,y:(samples[i].y+samples[i+1].y)/2});}
  const hits=mids.map(m=>fr.objectAtScreenPoint({x:m.x-rect.left,y:m.y-rect.top}));
  const pointWins=hits.filter(h=>h==='o1'||h==='o2').length, curveMisses=hits.filter(h=>h!==g.id&&h!=='o1'&&h!=='o2').length;
  return{gid:g.id,hits,pointWins,curveMisses,sampleGap:Math.hypot(samples[0].x-samples[1].x,samples[0].y-samples[1].y),mid:mids[10]};});
  assert(info.sampleGap>5,`samples too close for the test to mean anything: ${info.sampleGap}`);
  assert(info.curveMisses===0,`${info.curveMisses} between-vertex midpoints found neither the geodesic nor a point`);
  assert(info.hits.filter(h=>h===info.gid).length>=info.hits.length-2,'the great majority of midpoints must find the geodesic');
  await page.evaluate(([x,y])=>{const t=document.elementFromPoint(x,y);window.HyperDraw.openCanvasContextMenu({preventDefault(){},stopPropagation(){},clientX:x,clientY:y,target:t});},[info.mid.x,info.mid.y]);
  const opened=await page.evaluate(()=>{const m=document.getElementById('contextMenu');return m&&m.dataset.for;});
  assert(opened===info.gid,`menu opened for ${opened}, expected ${info.gid}`);
 }finally{await browser.close();}
});
  test('polygon tool: closes on the first vertex, double-click, Enter; Escape cancels; rubber band while drawing',async()=>{
  const {browser,page,errors}=await launch();
  try{
   const sq=[[300,250],[420,250],[430,360],[290,350]];
   const fresh=async()=>{await page.evaluate(()=>{window.HyperDraw.state=window.HyperDraw.state?window.HyperDraw.state:null;});};
   // (a) click the first vertex again (a few px off, inside the snap tolerance)
   await page.click('[data-tool="polygon"]');
   for(const [x,y] of sq){await page.mouse.click(x,y);await page.waitForTimeout(60);}
   await page.mouse.move(360,300);await page.waitForTimeout(80);
   const band=await page.evaluate(()=>({rubber:!!document.querySelector('[data-preview="poly-rubber"]'),close:!!document.querySelector('[data-preview="poly-close"]'),first:!!document.querySelector('[data-preview="poly-first"]')}));
   assert(band.rubber&&band.close&&band.first,'rubber band and closing edge: '+JSON.stringify(band));
   const n0=await page.evaluate(()=>window.HyperDraw.state.objects.filter(o=>o.type==='polygon').length);
   await page.mouse.click(sq[0][0]+4,sq[0][1]-3);await page.waitForTimeout(150);
   const n1=await page.evaluate(()=>({polys:window.HyperDraw.state.objects.filter(o=>o.type==='polygon').length,points:window.HyperDraw.state.objects.filter(o=>o.type==='point').length,msg:document.getElementById('message').textContent}));
   assert(n1.polys===n0+1,'clicking the first vertex must close the polygon: '+JSON.stringify(n1));
   assert(n1.points===4,'no extra vertex may be added: '+JSON.stringify(n1));
   assert(!(await page.evaluate(()=>document.querySelectorAll('[data-preview]').length)),'the band goes when the polygon closes');
   // (b) double-click on the last vertex
   await page.click('[data-tool="polygon"]');const before2=await page.evaluate(()=>window.HyperDraw.state.objects.filter(o=>o.type==='polygon').length);
   for(const [x,y] of [[320,240],[440,240],[400,350]]){await page.mouse.click(x,y);await page.waitForTimeout(60);}
   await page.mouse.dblclick(400,350);await page.waitForTimeout(150);
   assert((await page.evaluate(()=>window.HyperDraw.state.objects.filter(o=>o.type==='polygon').length))===before2+1,'double-click must finish the polygon');
   // (c) Enter finishes
   await page.click('[data-tool="polygon"]');const before3=await page.evaluate(()=>window.HyperDraw.state.objects.filter(o=>o.type==='polygon').length);
   for(const [x,y] of [[330,260],[450,260],[410,370]]){await page.mouse.click(x,y);await page.waitForTimeout(60);}
   await page.keyboard.press('Enter');await page.waitForTimeout(150);
   assert((await page.evaluate(()=>window.HyperDraw.state.objects.filter(o=>o.type==='polygon').length))===before3+1,'Enter must finish the polygon');
   // (d) Escape cancels: no polygon, no preview left
   await page.click('[data-tool="polygon"]');const before4=await page.evaluate(()=>window.HyperDraw.state.objects.filter(o=>o.type==='polygon').length);
   for(const [x,y] of [[340,270],[460,270]]){await page.mouse.click(x,y);await page.waitForTimeout(60);}
   await page.keyboard.press('Escape');await page.waitForTimeout(150);
   const esc=await page.evaluate(()=>({polys:window.HyperDraw.state.objects.filter(o=>o.type==='polygon').length,previews:document.querySelectorAll('[data-preview]').length}));
   assert(esc.polys===before4&&esc.previews===0,'Escape must cancel cleanly: '+JSON.stringify(esc));
   assert(!errors.length,errors.join(' | '));
  }finally{await browser.close();}
 });
 test('measure tool, automatic: two points give their distance, a segment its length, a polygon its area, two geodesics angle or distance',async()=>{
  const {browser,page,errors}=await launch();
  try{
   const build=async(src)=>{await page.evaluate(src);await page.evaluate(()=>window.HyperDraw.render());};
   const texts=()=>page.evaluate(()=>[...document.querySelectorAll('#sceneLayer text')].map(t=>t.textContent));
   const objects=()=>page.evaluate(()=>window.HyperDraw.state.objects.map(o=>o.type));
   const pnt=async(type,index)=>page.evaluate(([type,index])=>{const fr=window.HyperDraw,o=fr.state.objects.filter(x=>x.type===type)[index],r=fr.resolve(o.id);
    const svg=document.getElementById('canvas'),vb=svg.getBoundingClientRect(),s=fr.state.view.scale;return{x:vb.left+svg.clientWidth/2+r.point.x*s,y:vb.top+svg.clientHeight/2-r.point.y*s};},[type,index]);
   const onPath=async(type,index,f)=>page.evaluate(([type,index,f])=>{const fr=window.HyperDraw,o=fr.state.objects.filter(x=>x.type===type)[index];
    const e=[...document.querySelectorAll('#sceneLayer path.hit')].filter(el=>el.dataset.id===o.id)[0];const L=e.getTotalLength(),pt=e.getPointAtLength(L*f);const vb=document.getElementById('canvas').getBoundingClientRect();return{x:vb.left+pt.x,y:vb.top+pt.y};},[type,index,f]);
   const measure=async clicks=>{await page.click('[data-tool="measure"]');for(const q of clicks){await page.mouse.click(q.x,q.y);await page.waitForTimeout(110);}await page.waitForTimeout(100);};
   // two points
   await build(()=>{const fr=window.HyperDraw,H=window.HyperGeometry;fr.constructPoint(H.C(-.3,.2));fr.constructPoint(H.C(.35,-.1));fr.commit();});
   await measure([await pnt('point',0),await pnt('point',1)]);
   let t=await texts();assert(t.some(x=>/^distance = [\d.]+$/.test(x)),'two points must give a distance: '+t.join(' | '));
   assert(!t.some(x=>/unsupported/.test(x)),'no unsupported text');
   // a pick that cannot be measured: an empty spot -> status only, no object
   const nObj=await page.evaluate(()=>window.HyperDraw.state.objects.length);
   await page.mouse.click(60,60);await page.waitForTimeout(120);
   assert((await page.evaluate(()=>window.HyperDraw.state.objects.length))===nObj,'an unmeasurable pick must not create an object');
   // one segment -> its length (two clicks on the same segment: the automatic mode's own reading)
   await page.goto('file://'+path.join(root,'app.html'));await page.waitForTimeout(400);
   await build(()=>{const fr=window.HyperDraw,H=window.HyperGeometry;const M=H.C(-.35,.05),N=H.C(.4,-.1);const A=fr.constructPoint(H.lerp(M,H.unit(M),.25)),B=fr.constructPoint(H.lerp(N,H.unit(N),.25));fr.newObject('geodesic',{parents:[A.id,B.id]});fr.commit();});
   const g=await onPath('geodesic',0,0.5);await measure([g,g]);
   t=await texts();assert(t.some(x=>/^length = [\d.]+$/.test(x)),'a segment must give its length: '+t.join(' | '));
   // a polygon -> area, perimeter and angles
   await page.goto('file://'+path.join(root,'app.html'));await page.waitForTimeout(400);
   await build(()=>{const fr=window.HyperDraw,H=window.HyperGeometry;const A=fr.constructPoint(H.C(-.35,.25)),B=fr.constructPoint(H.C(.35,.25)),C2=fr.constructPoint(H.C(.2,-.35)),D=fr.constructPoint(H.C(-.25,-.3));fr.newObject('polygon',{parents:[A.id,B.id,C2.id,D.id]});fr.commit();});
   const edge=await page.evaluate(()=>{const r=document.querySelector('#sceneLayer .poly-fill').getBoundingClientRect();return{x:r.left+r.width*0.5,y:r.top+2};});
   await measure([edge]);
   t=await texts();assert(t.some(x=>/area = .*perimeter = .*angles = /.test(x)),'a polygon must give area/perimeter/angles: '+t.join(' | '));
   // two disjoint geodesics -> distance; two crossing -> angle
   await page.goto('file://'+path.join(root,'app.html'));await page.waitForTimeout(400);
   await build(()=>{const fr=window.HyperDraw,H=window.HyperGeometry;const A=fr.constructPoint(H.C(-.5,.45)),B=fr.constructPoint(H.C(.5,.35)),C2=fr.constructPoint(H.C(-.5,-.4)),D=fr.constructPoint(H.C(.5,-.45));fr.newObject('geodesic',{parents:[A.id,B.id]});fr.newObject('geodesic',{parents:[C2.id,D.id]});fr.commit();});
   await measure([await onPath('geodesic',0,0.3),await onPath('geodesic',1,0.7)]);
   t=await texts();assert(t.some(x=>/^distance = [\d.]+$/.test(x)),'disjoint geodesics must give their distance: '+t.join(' | '));
   await page.goto('file://'+path.join(root,'app.html'));await page.waitForTimeout(400);
   await build(()=>{const fr=window.HyperDraw,H=window.HyperGeometry;const A=fr.constructPoint(H.C(-.5,.4)),B=fr.constructPoint(H.C(.5,-.4)),C2=fr.constructPoint(H.C(-.5,-.4)),D=fr.constructPoint(H.C(.5,.4));fr.newObject('geodesic',{parents:[A.id,B.id]});fr.newObject('geodesic',{parents:[C2.id,D.id]});fr.commit();});
   await measure([await onPath('geodesic',0,0.15),await onPath('geodesic',1,0.85)]);
   t=await texts();assert(t.some(x=>/^angle = [\d.]+ rad/.test(x)),'crossing geodesics must give their angle: '+t.join(' | '));
   assert(!errors.length,errors.join(' | '));
  }finally{await browser.close();}
 });
 test('the context menu does not move the app layout',async()=>{
  const {browser,page}=await launch();
  try{const boxes=()=>page.evaluate(()=>[...document.querySelectorAll('#app > *')].filter(e=>e.id!=='contextMenu').map(e=>{const r=e.getBoundingClientRect();return[e.id||e.tagName,Math.round(r.width),Math.round(r.height),Math.round(r.left),Math.round(r.top)].join(':');}));
   const before=await boxes();const ids=await scene(page);
   await page.evaluate(({ids})=>window.HyperDraw.openContextMenu(300,200,[ids.geodesic]),{ids});
   const after=await boxes();assert(JSON.stringify(before)===JSON.stringify(after),JSON.stringify({before,after}));
  }finally{await browser.close();}
 });
 }


console.log(`\n${passed} checks passed; ${failed} failed.`);
process.exitCode=failed?1:0;
