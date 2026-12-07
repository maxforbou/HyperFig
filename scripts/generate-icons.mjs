// Rebuild the true-hyperbolic toolbar and model icons in index.html.
// Usage: node scripts/generate-icons.mjs [--check]
import fs from 'node:fs';
import vm from 'node:vm';
 import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),GTRI=require('./gtri-engine.js');
const file=process.argv[2]&&process.argv[2]!=='--check'?process.argv[2]:'index.html',check=process.argv.includes('--check');
const html=fs.readFileSync(file,'utf8'),geometry=html.split('// ==== GEOMETRY (pure, Node-testable) ====')[1].split('// ==== END GEOMETRY ====')[0],box={};vm.createContext(box);vm.runInContext(geometry,box);
const H=box.HyperGeometry,C=H.C,dec=x=>Number(x.toFixed(2)),P=z=>({x:8+6.2*z.x,y:8-6.2*z.y});
const d=(points,close=false)=>points.length?'M'+points.map((z,i)=>{const p=P(z);return`${i?'L':''}${dec(p.x)} ${dec(p.y)}`;}).join('')+(close?'Z':''):'';
const path=(points,cls='st',extra='',close=false)=>`<path class="${cls}" d="${d(points,close)}"${extra?' '+extra:''}/>`;
const dot=(z,r=.65,cls='sf')=>{const p=P(z);return`<circle class="${cls}" cx="${dec(p.x)}" cy="${dec(p.y)}" r="${r}"/>`;};
const boundary=()=>'<circle class="st thin" cx="8" cy="8" r="6.2"/>';
const full=g=>H.sampleGeodesic(g,28),seg=(g,a,b,n=16)=>H.geodesicSegmentSamples(g.endpoints?g:H.geodesicFromPoints(g.a,g.b),a,b,n),poly=points=>{let out=[];for(let i=0;i<points.length;i++)out.push(...seg(H.geodesicFromPoints(points[i],points[(i+1)%points.length]),points[i],points[(i+1)%points.length],6).slice(0,-1));return out;};
const unit=z=>H.unit(z),rightAngle=(v,a,b,s=.13)=>{const u=H.scale(unit(H.sub(a,v)),s),w=H.scale(unit(H.sub(b,v)),s);return[v?path([H.add(v,u),H.add(H.add(v,u),w),H.add(v,w)],'st thin'):''];};
const midpoint=(g,a,b)=>{const f=H.canonical(g);return f.inv(C(Math.tanh((H.artanh(f.phi(a).x)+H.artanh(f.phi(b).x))/2),0));};
const rotate=(z,a,t)=>H.rotatePoint(z,a,t),translate=(z,g,t)=>H.translatePoint(z,g,t);
const icons={};
icons.point=boundary()+dot(C(.15,-.1),.9)+path(full(H.geodesicFromPoints(C(-.75,.3),C(.65,-.45))),'st thin','stroke-dasharray="1.2 1.5"');
{
 const a=C(-.38,.12),g=H.geodesicFromPoints(a,C(1,0)),b=H.translatePoint(a,g,.9);
 icons.atDistance=boundary()+path(full(g),'st thin')+path(seg(g,a,b),'st')+dot(a)+dot(b)+path([H.lerp(a,b,.52),H.lerp(a,b,.58)],'st thin');
}
icons.geodesic=boundary()+path(full(H.geodesicFromPoints(C(-.8,.35),C(.7,-.4))));
{
 const a=C(-.5,.2),b=C(.42,.35),base=H.geodesicFromPoints(a,b),m=midpoint(base,a,b),f=H.canonical(base),perp=H.geodesicFromPoints(f.inv(C(0,1)),f.inv(C(0,-1)));
 icons.bisector=boundary()+path(seg(base,a,b),'st')+path(full(perp),'st thin','stroke-dasharray="1.2 1.4"')+dot(a)+dot(b)+dot(m,.55)+rightAngle(m,a,f.inv(C(0,1)));
}
{
 const v=C(.02,.12),a=C(-.7,.55),b=C(.68,.48),f=z=>H.mobiusMinus(z,v),dir=H.unit(H.add(H.unit(f(a)),H.unit(f(b)))),end=H.mobiusPlus(v,dir),bis=H.geodesicFromPoints(v,end);
 icons.angleBisector=boundary()+path(seg(H.geodesicFromPoints(v,a),v,a),'st')+path(seg(H.geodesicFromPoints(v,b),v,b),'st')+path(full(bis),'st thin','stroke-dasharray="1.2 1.4"')+dot(v);
}
{
 const g=H.geodesicFromPoints(C(-.75,-.4),C(.8,.15)),p=C(.25,.65),foot=H.pointToGeodesic(p,g).foot,perp=H.geodesicFromPoints(p,foot);
 icons.perpendicular=boundary()+path(full(g),'st')+path(seg(perp,p,foot),'st')+dot(p)+rightAngle(foot,p,g.endpoints[0]);
}
{
 const angle=x=>C(Math.cos(x*Math.PI/180),Math.sin(x*Math.PI/180)),g1=H.geodesicFromEndpoints(angle(140),angle(220)),g2=H.geodesicFromEndpoints(angle(-40),angle(40)),cp=H.commonPerpendicular(g1,g2);
 icons.commonPerp=boundary()+path(full(g1),'st')+path(full(g2),'st')+path(seg(cp.geodesic,cp.feet[0],cp.feet[1]),'st')+rightAngle(cp.feet[0],cp.feet[1],g1.endpoints[0])+rightAngle(cp.feet[1],cp.feet[0],g2.endpoints[0]);
}
{
 const a=C(-.45,.15),b=C(.5,.35),g=H.geodesicFromPoints(a,b);icons.arc=boundary()+path(seg(g,a,b,24),'st')+dot(a)+dot(b);
}
{
 const c=C(.28,-.12),r=.72,e=H.hyperbolicCircle(c,r);icons.circle=boundary()+path(H.sampleCircle(e.center,e.radius,40),'st')+dot(c,.8)+path([c,e.center],'st thin','stroke-dasharray="1.1 1.4"');
}
{
 const g=H.geodesicFromEndpoints(C(-.9,-.436),C(.9,-.436)),hc=H.hypercycle(g,.55);icons.hypercycle=boundary()+path(full(g),'st thin','stroke-dasharray="1.2 1.4"')+path(H.sampleHypercycle(hc)[0],'st');
}
{
 const xi=C(1,0),p=C(-.15,.35),hc=H.horocycle(xi,p);icons.horocycle=boundary()+path(H.sampleCircle(hc.center,hc.radius,40),'st')+dot(xi,.85);
}
{
 const seed=H.seedTessellation(5,4,0).polygons[0];icons.polygon=boundary()+path(poly(seed),'st', '',true);
}
{
 const t=H.regularTiling(7,3,2),out=[boundary()];for(const p of t.polygons)out.push(path(poly(p),'st','',true));icons.tessellation=out.join('');
}
{
 const t=H.triangleTiling(2,3,7,1),out=[boundary()];for(const tri of t.triangles)out.push(path(poly(tri.points),tri.shaded?'sf':'st',tri.shaded?'fill-opacity=".24"':'',true));icons.triangleTiling=out.join('');
}
{
 const t=H.triangleTiling(2,3,7,1),out=[boundary()];for(const tri of t.triangles)out.push(path(poly(tri.points),'st thin','opacity=".6"',true));out.push(path(poly(t.triangles[0].points),'sf','fill-opacity=".65"',true));icons.fundamental=out.join('');
}
{
 const f=GTRI.figure({pattern:'UUU',crossed:false,gramCrossed:false,vertices:[.9,.9,.9]}),out=[boundary()];let body='';for(const side of f.sides)body+=path(seg(f.geodesics[side.line],side.a,side.b),'st');for(let k=0;k<3;k++)body+=path(seg(f.orthogeodesics[k],f.feet[k][0].point,f.feet[k][1].point),'st thin','stroke="var(--accent)" stroke-dasharray="1.3 1.3"');icons.generalizedTriangle=out.join('')+body;
}
const triangle=[C(-.55,.02),C(-.28,.34),C(-.08,.08)],mirror=H.geodesicFromPoints(C(-1,0),C(1,0));
icons.reflect=boundary()+path(full(mirror),'st thin','stroke-dasharray="1.2 1.4"')+path(poly(triangle),'st','',true)+path(poly(triangle.map(z=>H.reflectPoint(z,mirror))),'st','stroke="var(--accent)"',true);
{
 const a=C(.04,-.02),image=triangle.map(z=>rotate(z,a,Math.PI/2)),arc=Array.from({length:13},(_,i)=>H.add(a,H.scale(C(Math.cos(i*Math.PI/24),Math.sin(i*Math.PI/24)),.42)));icons.rotate=boundary()+path(poly(triangle),'st','',true)+path(poly(image),'st','stroke="var(--accent)"',true)+path(arc,'st thin')+dot(a,.6)+path([arc.at(-2),arc.at(-1)],'st thin');
}
{
 const g=mirror,L=.95,image=triangle.map(z=>translate(z,g,L)),start=H.scale(triangle.reduce(H.add,C()),1/3),end=translate(start,g,L);
 icons.translate=boundary()+path(full(g),'st thin','stroke-dasharray="1.2 1.4"')+path(poly(triangle),'st','',true)+path(poly(image),'st','stroke="var(--accent)"',true)+path([start,end],'st thin')+path([H.lerp(start,end,.88),end],'st');
}
{
 const a=C(.1,-.08),image=triangle.map(z=>rotate(z,a,2.1));icons.applyIsometry=boundary()+path(poly(triangle),'st','',true)+path(poly(image),'st','stroke="var(--accent)"',true)+path(H.sampleGeodesic(H.geodesicFromPoints(a,C(.8,.45)),24),'st thin','stroke-dasharray="1.2 1.4"')+dot(a,.6);
}
{
 const a=C(.12,-.04),out=[boundary()];for(const radius of[.22,.42])out.push(path(H.sampleCircle(H.hyperbolicCircle(a,radius).center,H.hyperbolicCircle(a,radius).radius,28),'st thin'));for(let i=0;i<3;i++){const end=rotate(C(.95,0),a,i*Math.PI/3);out.push(path(full(H.geodesicFromPoints(a,end)),'st'));}icons.coordinateGrid=out.join('')+dot(a,.6);
}
function source(){return'/* BEGIN GENERATED HYPERBOLIC ICONS */\nconst GENERATED_ICONS={\n'+Object.entries(icons).map(([key,value])=>` ${key}:${JSON.stringify(value)}`).join(',\n')+'\n};\n/* END GENERATED HYPERBOLIC ICONS */';}
const models={};
{
 const angle=x=>C(Math.cos(x*Math.PI/180),Math.sin(x*Math.PI/180)),g1=H.geodesicFromEndpoints(angle(-30),angle(30)),g2=H.geodesicFromEndpoints(angle(30),angle(90)),common='<circle class="st thin" cx="8" cy="8" r="6.2"/>';
 models.disk=common+path(full(g1),'st')+path(full(g2),'st thin');
 models.klein=common+path(full(g1).map(H.klein),'st')+path(full(g2).map(H.klein),'st thin');
 const axis='<path class="st thin" d="M1.8 10h12.4"/>',samples=[full(g1).map(H.uhp),full(g2).map(H.uhp)],extent=Math.max(1,...samples.flatMap(points=>points.map(z=>Math.abs(z.x))),...samples.flatMap(points=>points.map(z=>Math.abs(z.y)))),scale=Math.min(4,5/extent);
 const half=(points,cls)=>{const d=points.map((z,i)=>`${i?'L':'M'}${dec(8+z.x*scale)} ${dec(10-z.y*scale)}`).join('');return`<path class="${cls}" d="${d}"/>`;};
 models.halfplane=axis+half(samples[0],'st')+half(samples[1],'st thin');
}
let output=html.replace(/\/\* BEGIN GENERATED HYPERBOLIC ICONS \*\/[\s\S]*?\/\* END GENERATED HYPERBOLIC ICONS \*\//,()=>source());
for(const[name,body]of Object.entries(models)){const re=new RegExp(`<!-- GENERATED MODEL ICON ${name} -->[\\s\\S]*?<!-- END GENERATED MODEL ICON ${name} -->`);output=output.replace(re,`<!-- GENERATED MODEL ICON ${name} -->${body}<!-- END GENERATED MODEL ICON ${name} -->`);}
if(check){if(output!==html){console.error(`${file}: generated hyperbolic icons are stale; run node scripts/generate-icons.mjs`);process.exitCode=1;}else console.log(JSON.stringify({ok:true,icons:Object.keys(icons).length,models:Object.keys(models).length}));}
else{if(output===html)throw Error('No generated icon blocks changed');fs.writeFileSync(file,output);console.log(JSON.stringify({output:file,icons:Object.keys(icons).length,models:Object.keys(models).length,bytes:Buffer.byteLength(output)}));}
