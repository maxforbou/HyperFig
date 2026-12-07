// Generate bounded construction schematics and whole model glyphs.
// Usage: node scripts/generate-icons.mjs [--check]
import fs from 'node:fs';
import vm from 'node:vm';
const file=process.argv[2]&&process.argv[2]!=='--check'?process.argv[2]:'index.html';
const check=process.argv.includes('--check');
const html=fs.readFileSync(file,'utf8'),geometry=html.split('// ==== GEOMETRY (pure, Node-testable) ====')[1].split('// ==== END GEOMETRY ====')[0],box={};vm.createContext(box);vm.runInContext(geometry,box);
const H=box.HyperGeometry,C=H.C;
const path=(data,accent=false,extra='')=>`<path class="${accent?'st result':'st'}" d="${data}"${extra?' '+extra:''}/>`;
const line=(x1,y1,x2,y2,accent=false,extra='')=>`<line class="${accent?'st result':'st'}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"${extra?' '+extra:''}/>`;
const dot=(x,y,accent=false,r=.62)=>`<circle class="${accent?'sf result':'sf'}" cx="${x}" cy="${y}" r="${r}"/>`;
const thin=data=>path(data,false,'stroke-dasharray="1.4 1.5"');
const right=(x,y)=>path(`M${x} ${y-1.65}L${x+1.65} ${y-1.65}L${x+1.65} ${y}`);
const neutralTriangle=(x,y)=>path(`M${x} ${y}L${x+2.7} ${y+.9}L${x+.7} ${y+2.4}Z`);
const icons={};
icons.point=dot(8,8,true,.95);
icons.atDistance=thin('M2 8H11.8')+dot(2.7,8)+path('M7.2 7V9')+dot(12.6,8,true,.9);
icons.geodesic=path('M2.6 12.4Q7.6 2.8 13.4 3.6',true)+dot(2.6,12.4)+dot(13.4,3.6);
icons.bisector=line(2.3,11.6,13.7,4.4)+dot(2.8,11.2)+dot(13.2,4.8)+path('M5.2 13.4L6.2 11.6M10.4 8.2L11.4 6.4')+line(8,2.2,8,13.8,true)+path('M7.2 9.5L8.8 7.9L10.4 9.5');
icons.angleBisector=path('M8 10.4L2.5 3M8 10.4L13.5 3')+dot(8,10.4)+line(8,10.4,8,1.8,true)+path('M5.5 5.8Q6.4 7.5 8 7.6M8 7.6Q9.6 7.5 10.5 5.8',true);
icons.perpendicular=line(2.3,10.8,13.7,10.8)+dot(10.6,3.2)+line(10.6,4.1,10.6,10.8,true)+right(10.6,10.8);
icons.commonPerp=path('M2.2 3.2Q5.9 5.2 5.2 13.6M13.8 3.2Q10.1 5.2 10.8 13.6')+line(6.6,8.3,9.4,8.3,true)+path('M6.4 7.1V9.4M9.5 7.1V9.4');
icons.arc=thin('M8 2.25A5.75 5.75 0 1 1 7.99 2.25')+path('M3.7 4.18A5.75 5.75 0 0 1 12.3 4.18',true)+dot(3.7,4.18)+dot(12.3,4.18);
icons.circle=`<circle class="st result" cx="8.1" cy="8.1" r="5.7"/>`+dot(8.1,8.1)+line(8.1,8.1,12.5,5.2);
icons.hypercycle=path('M2.1 13.2L13.9 13.2')+path('M2.1 5.1Q8 12.8 13.9 5.1',true)+line(8.1,8.2,8.1,9.5,true)+right(8.1,9.5);
icons.horocycle='<circle class="st result" cx="8" cy="9" r="4.5"/><path class="st thin" d="M12.5 9C14.3 7 14.3 5 13.7 3.8"/>'+dot(12.5,9);
icons.polygon=path('M3.1 6.8L8 2.3L13.1 6.4L11.1 13.6L4.5 12.6Z',true);
{
 const regular=n=>Array.from({length:n},(_,i)=>{const a=-Math.PI/2+i*Math.PI*2/n;return[8+5.5*Math.cos(a),8+5.5*Math.sin(a)];});
 const hex=regular(7).map((p,i)=>(i?'L':'M')+p.map(x=>x.toFixed(2)).join(' ')).join('')+'Z';
 icons.tessellation=path(hex,true)+path('M8 2.3L8 4.4M12.5 5.1L10.7 6.1M13.7 10.8L11.5 10M10.2 13.6L9.2 11.7M4.6 13.5L5.7 11.6M2.5 9.5L4.4 8.9M3.5 4.7L5.4 5.6');
}
icons.triangleTiling=path('M8 2.4L13.5 12.8H2.5Z',true)+path('M8 2.4L8 12.8M2.5 12.8L10.8 7.6M13.5 12.8L5.2 7.6M5.2 7.6H10.8',false,'fill-opacity="0"')+path('M5.2 7.6L8 12.8H2.5Z',true,'fill-opacity="0.18"');
icons.fundamental=path('M8 2.5L11.6 4.3L13.5 8.2L11.6 12L8 13.5L4.4 12L2.5 8.2L4.4 4.3Z',true,'fill-opacity="0.22"')+path('M5.5 3.1L6.1 4.2M10.2 11.8L10.8 13M3 9.4L4.2 8.9M11.8 7.4L13 8M5.5 12.7L7.1 13.5M4.8 13.4L5.3 12.3M9.1 2.5L10.7 3.3M10 2.1L10.5 3.2');
icons.generalizedTriangle=path('M2.6 12.8L13.2 13.5L7.8 2.4Z',true)+path('M4.4 10.2L3 7.1M9.2 10.9L12.4 7.6M7.5 6.5L10.7 4.4')+path('M3.7 8.7L5.1 7.5M10.3 9.5L11.6 8.3M8.5 5.1L9.8 4.1');
icons.coordinateGrid='<circle class="st thin" cx="8" cy="8" r="5.8"/><circle class="st thin" cx="8" cy="8" r="3.4"/>'+line(8,1.8,8,14.2,true)+line(2.2,8,13.8,8,true)+dot(8,8);
icons.reflect=line(8,2,8,14)+thin('M8 2V14')+path('M2.2 10.6L4.8 11.9L3.1 13.5Z')+path('M13.8 2.5L11.2 3.8L12.9 5.4Z',true);
icons.rotate=thin('M4.5 10.5A3.8 3.8 0 0 1 11.5 4.2')+path('M10 2.6L13.1 3.5L13.7 6.6')+neutralTriangle(2.4,9)+path('M11 5.1L13.6 4.3L13.1 7Z',true)+dot(8,8);
icons.translate=neutralTriangle(2.1,8.4)+path('M11.1 10.8L13.8 11.7L12.5 13.4Z',true)+line(4.1,7.7,12,7.7,true)+path('M9.9 6.3L12 7.7L9.9 9.1',true);
icons.newIsometry='<text x="7" y="11.5" text-anchor="middle" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="5.2" font-weight="650" fill="currentColor">iso</text>'+line(11.8,2.4,11.8,6.4,true)+line(9.8,4.4,13.8,4.4,true);
icons.applyIsometry='<text x="8" y="11.8" text-anchor="middle" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="7.5" font-weight="650" fill="currentColor">iso</text>';
function source(){return'/* BEGIN GENERATED HYPERBOLIC ICONS */\nconst GENERATED_ICONS={\n'+Object.entries(icons).map(([key,value])=>` ${key}:${JSON.stringify(value)}`).join(',\n')+'\n};\n/* END GENERATED HYPERBOLIC ICONS */';}
const models={};
{
 const angle=a=>C(Math.cos(a*Math.PI/180),Math.sin(a*Math.PI/180)),g1=H.geodesicFromEndpoints(angle(0),angle(90)),g2=H.geodesicFromEndpoints(angle(150),angle(290)),samples=[H.sampleGeodesic(g1,30),H.sampleGeodesic(g2,30)];
 const pts=(z,klein=false)=>({x:8+(klein?H.klein(z).x:z.x)*6.08,y:8-(klein?H.klein(z).y:z.y)*6.08}),data=(points,klein=false)=>`M${points.map((z,i)=>{const p=pts(z,klein);return`${i?'L':''}${p.x.toFixed(2)} ${p.y.toFixed(2)}`;}).join('')}`,circle=`<circle class="st thin" cx="8" cy="8" r="6.08"/>`;
 models.disk=circle+path(data(samples[0]),true)+path(data(samples[1]));
 models.klein=circle+path(data(samples[0],true),true)+path(data(samples[1],true),true);
 const halfSamples=[[-1.4,1.85],[1.6,1.85]].map(([cx,r])=>Array.from({length:41},(_,i)=>H.C(cx-r*Math.cos(i*Math.PI/40),r*Math.sin(i*Math.PI/40))));
 models.halfplane='<path class="st thin" d="M1.8 12h12.4"/>'+halfSamples.map((points,i)=>`M${points.map((z,j)=>{const p=H.uhp(z),x=8+p.x*1.75,y=12-p.y*1.75;return`${j?'L':''}${x.toFixed(2)} ${y.toFixed(2)}`;}).join('')}`).map(data=>path(data,true)).join('');
}
let output=html.replace(/\/\* BEGIN GENERATED HYPERBOLIC ICONS \*\/[\s\S]*?\/\* END GENERATED HYPERBOLIC ICONS \*\//,()=>source());
for(const[name,body]of Object.entries(models)){const re=new RegExp(`<!-- GENERATED MODEL ICON ${name} -->[\\s\\S]*?<!-- END GENERATED MODEL ICON ${name} -->`);output=output.replace(re,`<!-- GENERATED MODEL ICON ${name} -->${body}<!-- END GENERATED MODEL ICON ${name} -->`);}
if(check){if(output!==html){console.error(`${file}: generated hyperbolic icons are stale; run node scripts/generate-icons.mjs`);process.exitCode=1;}else console.log(JSON.stringify({ok:true,icons:Object.keys(icons).length,models:Object.keys(models).length}));}
else{if(output===html)throw Error('No generated icon blocks changed');fs.writeFileSync(file,output);console.log(JSON.stringify({output:file,icons:Object.keys(icons).length,models:Object.keys(models).length,bytes:Buffer.byteLength(output)}));}
