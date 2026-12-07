// Rebuild the true-hyperbolic toolbar and model icons in index.html.
// Every icon uses a magnified, local camera of the same constructions as the app.
// Usage: node scripts/generate-icons.mjs [--check]
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),GTRI=require('./gtri-engine.js');
const file=process.argv[2]&&process.argv[2]!=='--check'?process.argv[2]:'index.html',check=process.argv.includes('--check');
const html=fs.readFileSync(file,'utf8'),geometry=html.split('// ==== GEOMETRY (pure, Node-testable) ====')[1].split('// ==== END GEOMETRY ====')[0],box={};vm.createContext(box);vm.runInContext(geometry,box);
const H=box.HyperGeometry,C=H.C,dec=x=>Number(x.toFixed(2));
let view={cx:0,cy:0,k:6.2};
const P=z=>({x:8+(z.x-view.cx)*view.k,y:8-(z.y-view.cy)*view.k});
const frame=(centre,radius,body)=>{const before=view;view={cx:centre.x,cy:centre.y,k:5.6/radius};const out=body();view=before;return out;};
const d=(points,close=false)=>points.length?'M'+points.map((z,i)=>{const p=P(z);return`${i?'L':''}${dec(p.x)} ${dec(p.y)}`;}).join('')+(close?'Z':''):'';
const path=(points,cls='st',extra='',close=false)=>`<path class="${cls}" d="${d(points,close)}"${extra?' '+extra:''}/>`;
const dot=(z,r=.6,cls='sf')=>{const p=P(z);return`<circle class="${cls}" cx="${dec(p.x)}" cy="${dec(p.y)}" r="${r}"/>`;};
// The circle is emitted only for constructions whose endpoint/tangency boundary is meaningful; the crop shows its arc.
const boundary=()=>{const p=P(C());return`<circle class="st thin" cx="${dec(p.x)}" cy="${dec(p.y)}" r="${dec(view.k)}"/>`;};
const full=g=>H.sampleGeodesic(g,36),seg=(g,a,b,n=20)=>H.geodesicSegmentSamples(g.endpoints?g:H.geodesicFromPoints(g.a,g.b),a,b,n),poly=points=>{let out=[];for(let i=0;i<points.length;i++)out.push(...seg(H.geodesicFromPoints(points[i],points[(i+1)%points.length]),points[i],points[(i+1)%points.length],7).slice(0,-1));return out;};
const rightAngle=(v,a,b,s=.17)=>{const u=H.scale(H.unit(H.sub(a,v)),s),w=H.scale(H.unit(H.sub(b,v)),s);return path([H.add(v,u),H.add(H.add(v,u),w),H.add(v,w)],'st');};
const midpoint=(g,a,b)=>{const f=H.canonical(g);return f.inv(C(Math.tanh((H.artanh(f.phi(a).x)+H.artanh(f.phi(b).x))/2),0));};
const rotate=(z,a,t)=>H.rotatePoint(z,a,t),translate=(z,g,t)=>H.translatePoint(z,g,t);
const icons={};
icons.point=frame(C(.15,-.1),.35,()=>dot(C(.15,-.1),.85)+path(full(H.geodesicFromPoints(C(-.75,.3),C(.65,-.45))),'st thin','stroke-dasharray="1.2 1.5"'));
{
 const a=C(-.38,.12),g=H.geodesicFromPoints(a,C(1,0)),b=H.translatePoint(a,g,.9),m=midpoint(g,a,b);
 icons.atDistance=frame(m,.42,()=>path(full(g),'st thin')+path(seg(g,a,b),'st')+dot(a)+dot(b)+path([H.lerp(a,b,.49),H.lerp(a,b,.53)],'st'));
}
{
 const g=H.geodesicFromPoints(C(-.8,.55),C(.65,-.65)),m=full(g)[Math.floor(full(g).length/2)];
 icons.geodesic=frame(m,.58,()=>boundary()+path(full(g))+dot(g.endpoints[0],.55)+dot(g.endpoints[1],.55));
}
{
 const a=C(-.5,.2),b=C(.42,.35),base=H.geodesicFromPoints(a,b),m=midpoint(base,a,b),f=H.canonical(base),perp=H.geodesicFromPoints(f.inv(C(0,1)),f.inv(C(0,-1)));
 icons.bisector=frame(m,.48,()=>path(seg(base,a,b),'st')+path(full(perp),'st thin','stroke-dasharray="1.2 1.4"')+dot(a)+dot(b)+dot(m,.5)+rightAngle(m,a,f.inv(C(0,1))));
}
{
 const v=C(.02,.12),a=C(-.7,.55),b=C(.68,.48),f=z=>H.mobiusMinus(z,v),dir=H.unit(H.add(H.unit(f(a)),H.unit(f(b)))),end=H.mobiusPlus(v,dir),bis=H.geodesicFromPoints(v,end);
 icons.angleBisector=frame(v,.56,()=>path(seg(H.geodesicFromPoints(v,a),v,a),'st')+path(seg(H.geodesicFromPoints(v,b),v,b),'st')+path(full(bis),'st thin','stroke-dasharray="1.2 1.4"')+dot(v));
}
{
 const g=H.geodesicFromPoints(C(-.75,-.4),C(.8,.15)),p=C(.25,.65),foot=H.pointToGeodesic(p,g).foot,perp=H.geodesicFromPoints(p,foot);
 icons.perpendicular=frame(foot,.48,()=>path(full(g),'st')+path(seg(perp,p,foot),'st')+dot(p)+rightAngle(foot,p,g.endpoints[0]));
}
{
 const angle=x=>C(Math.cos(x*Math.PI/180),Math.sin(x*Math.PI/180)),g1=H.geodesicFromEndpoints(angle(140),angle(220)),g2=H.geodesicFromEndpoints(angle(-40),angle(40)),cp=H.commonPerpendicular(g1,g2),m=H.lerp(cp.feet[0],cp.feet[1],.5);
 icons.commonPerp=frame(m,.57,()=>boundary()+path(full(g1),'st')+path(full(g2),'st')+path(seg(cp.geodesic,cp.feet[0],cp.feet[1]),'st')+rightAngle(cp.feet[0],cp.feet[1],g1.endpoints[0])+rightAngle(cp.feet[1],cp.feet[0],g2.endpoints[0]));
}
{
 const a=C(-.45,.15),b=C(.5,.35),g=H.geodesicFromPoints(a,b),m=midpoint(g,a,b);icons.arc=frame(m,.4,()=>path(seg(g,a,b,28),'st')+dot(a)+dot(b));
}
{
 const c=C(.28,-.12),r=.72,e=H.hyperbolicCircle(c,r);icons.circle=frame(e.center,.65,()=>path(H.sampleCircle(e.center,e.radius,44),'st')+dot(c,.75)+path([c,e.center],'st thin','stroke-dasharray="1.1 1.4"'));
}
{
 const g=H.geodesicFromEndpoints(C(-.9,-.436),C(.9,-.436)),hc=H.hypercycle(g,.55),branch=H.sampleHypercycle(hc)[0],m=branch[Math.floor(branch.length/2)];icons.hypercycle=frame(m,.57,()=>boundary()+path(full(g),'st thin','stroke-dasharray="1.2 1.4"')+path(branch,'st'));
}
{
 const xi=C(1,0),p=C(-.15,.35),hc=H.horocycle(xi,p),touch=H.lerp(xi,p,.28);icons.horocycle=frame(touch,.52,()=>boundary()+path(H.sampleCircle(hc.center,hc.radius,44),'st')+dot(xi,.8));
}
{
 const seed=H.seedTessellation(5,4,0).polygons[0];icons.polygon=frame(C(),.62,()=>path(poly(seed),'st','',true));
}
{
 const t=H.regularTiling(7,3,2),seed=t.polygons[0],v=seed[0],near=p=>Math.min(...p.map(z=>H.abs(H.sub(z,v)))),incident=t.polygons.filter(p=>near(p)<1e-6),extra=t.polygons.filter(p=>!incident.includes(p)).sort((a,b)=>near(a)-near(b)).slice(0,2),chosen=[...incident,...extra];
 icons.tessellation=frame(v,.66,()=>chosen.map(p=>path(poly(p),'st','',true)).join(''));
}
{
 const t=H.triangleTiling(2,3,7,3),seed=t.triangles[0],centre=seed.points[0],near=x=>Math.min(...x.points.map(z=>H.abs(H.sub(z,centre)))),chosen=t.triangles.filter(x=>near(x)<1e-6).slice(0,5);
 icons.triangleTiling=frame(centre,.27,()=>chosen.map(tri=>(tri.shaded?path(poly(tri.points),'sf','fill-opacity=".28"',true):'')+path(poly(tri.points),'st','',true)).join(''));
}
{
 const t=H.triangleTiling(2,3,7,2),main=t.triangles.find(x=>x.shaded)||t.triangles[0],centre=main.points[0],near=x=>Math.min(...x.points.map(z=>H.abs(H.sub(z,centre)))),chosen=t.triangles.filter(x=>near(x)<1e-6).slice(0,4);
 icons.fundamental=frame(centre,.27,()=>chosen.filter(x=>x!==main).map(tri=>path(poly(tri.points),'st thin','opacity=".55"',true)).join('')+path(poly(main.points),'sf','fill-opacity=".45"',true)+path(poly(main.points),'st','',true));
}
{
 const f=GTRI.figure({pattern:'UUU',crossed:false,gramCrossed:false,vertices:[.9,.9,.9]}),gtPoints=f.sides.flatMap(side=>[side.a,side.b]).filter(Boolean),centre=H.scale(gtPoints.reduce(H.add,C()),1/gtPoints.length);
 icons.generalizedTriangle=frame(centre,.65,()=>{let body='';for(const side of f.sides)body+=path(seg(f.geodesics[side.line],side.a,side.b),'st');for(let k=0;k<3;k++)body+=path(seg(f.orthogeodesics[k],f.feet[k][0].point,f.feet[k][1].point),'st thin','stroke="var(--accent)" stroke-dasharray="1.3 1.3"');return body;});
}
const triangle=[C(-.55,.02),C(-.28,.34),C(-.08,.08)],mirror=H.geodesicFromPoints(C(-1,0),C(1,0));
{
 const image=triangle.map(z=>H.reflectPoint(z,mirror)),all=[...triangle,...image],m=H.scale(all.reduce(H.add,C()),1/all.length);
 icons.reflect=frame(m,.6,()=>path(full(mirror),'st thin','stroke-dasharray="1.2 1.4"')+path(poly(triangle),'st','',true)+path(poly(image),'st','stroke="var(--accent)"',true));
}
{
 const a=C(.04,-.02),image=triangle.map(z=>rotate(z,a,Math.PI/2)),all=[...triangle,...image],m=H.scale(all.reduce(H.add,C()),1/all.length),arc=Array.from({length:13},(_,i)=>H.add(a,H.scale(C(Math.cos(i*Math.PI/24),Math.sin(i*Math.PI/24)),.42)));
 icons.rotate=frame(m,.7,()=>path(poly(triangle),'st','',true)+path(poly(image),'st','stroke="var(--accent)"',true)+path(arc,'st thin')+dot(a,.6)+path([arc.at(-2),arc.at(-1)],'st'));
}
{
 const g=mirror,L=.95,image=triangle.map(z=>translate(z,g,L)),all=[...triangle,...image],m=H.scale(all.reduce(H.add,C()),1/all.length),start=H.scale(triangle.reduce(H.add,C()),1/3),end=translate(start,g,L);
 icons.translate=frame(m,.68,()=>path(full(g),'st thin','stroke-dasharray="1.2 1.4"')+path(poly(triangle),'st','',true)+path(poly(image),'st','stroke="var(--accent)"',true)+path([start,end],'st thin')+path([H.lerp(start,end,.88),end],'st'));
}
{
 const a=C(.1,-.08),image=triangle.map(z=>rotate(z,a,2.1)),all=[...triangle,...image],m=H.scale(all.reduce(H.add,C()),1/all.length);
 icons.applyIsometry=frame(m,.7,()=>path(poly(triangle),'st','',true)+path(poly(image),'st','stroke="var(--accent)"',true)+path(H.sampleGeodesic(H.geodesicFromPoints(a,C(.8,.45)),28),'st thin','stroke-dasharray="1.2 1.4"')+dot(a,.6));
}
{
 const a=C(.12,-.04),ends=[.22,.42].map(radius=>H.hyperbolicCircle(a,radius));
 icons.coordinateGrid=frame(a,.65,()=>ends.map(e=>path(H.sampleCircle(e.center,e.radius,34),'st thin')).join('')+[0,1,2].map(i=>{const end=rotate(C(.95,0),a,i*Math.PI/3);return path(full(H.geodesicFromPoints(a,end)),'st');}).join('')+dot(a,.6));
}
function source(){return'/* BEGIN GENERATED HYPERBOLIC ICONS */\nconst GENERATED_ICONS={\n'+Object.entries(icons).map(([key,value])=>` ${key}:${JSON.stringify(value)}`).join(',\n')+'\n};\n/* END GENERATED HYPERBOLIC ICONS */';}
const models={};
{
 const g1=H.geodesicFromEndpoints(H.fromUhp(C(-3.5,0)),H.fromUhp(C(.5,0))),g2=H.geodesicFromEndpoints(H.fromUhp(C(-.5,0)),H.fromUhp(C(3.5,0))),cross=H.geodesicIntersection(g1,g2);
 models.disk=frame(cross,.64,()=>boundary()+path(full(g1),'st')+path(full(g2),'st'));
 models.klein=frame(cross,.64,()=>boundary()+path(full(g1).map(H.klein),'st')+path(full(g2).map(H.klein),'st'));
 const axis='<path class="st thin" d="M1.8 12h12.4"/>',samples=[full(g1).map(H.uhp),full(g2).map(H.uhp)],scale=1.8;
 const half=(points,cls)=>{const d=points.map((z,i)=>`${i?'L':'M'}${dec(8+z.x*scale)} ${dec(12-z.y*scale)}`).join('');return`<path class="${cls}" d="${d}"/>`;};
 models.halfplane=axis+half(samples[0],'st')+half(samples[1],'st');
}
let output=html.replace(/\/\* BEGIN GENERATED HYPERBOLIC ICONS \*\/[\s\S]*?\/\* END GENERATED HYPERBOLIC ICONS \*\//,()=>source());
for(const[name,body]of Object.entries(models)){const re=new RegExp(`<!-- GENERATED MODEL ICON ${name} -->[\\s\\S]*?<!-- END GENERATED MODEL ICON ${name} -->`);output=output.replace(re,`<!-- GENERATED MODEL ICON ${name} -->${body}<!-- END GENERATED MODEL ICON ${name} -->`);}
if(check){if(output!==html){console.error(`${file}: generated hyperbolic icons are stale; run node scripts/generate-icons.mjs`);process.exitCode=1;}else console.log(JSON.stringify({ok:true,icons:Object.keys(icons).length,models:Object.keys(models).length}));}
else{if(output===html)throw Error('No generated icon blocks changed');fs.writeFileSync(file,output);console.log(JSON.stringify({output:file,icons:Object.keys(icons).length,models:Object.keys(models).length,bytes:Buffer.byteLength(output)}));}
