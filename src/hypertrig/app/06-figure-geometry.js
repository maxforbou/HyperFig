function labelNormal(curves,anchor){
 // Push away from the tangent of every curve through/near the anchor; labels of adjacent edges then separate.
 let nx=0,ny=0,found=false;
 for(const branch of curves){let bi=-1,bd=Infinity;for(let i=0;i<branch.length;i++){const q=branch[i],d=(q.x-anchor.x)**2+(q.y-anchor.y)**2;if(d<bd){bd=d;bi=i;}}if(bi<0||bd>.004)continue;const a=branch[Math.max(0,bi-2)],b=branch[Math.min(branch.length-1,bi+2)],tx=b.x-a.x,ty=b.y-a.y,tn=Math.hypot(tx,ty)||1;let px=-ty/tn,py=tx/tn;const dx=anchor.x-branch[bi].x,dy=anchor.y-branch[bi].y;if(px*dx+py*dy<0){px=-px;py=-py;}nx+=px;ny+=py;found=true;}
 if(!found)return{x:0.7071,y:0.7071};
 const n=Math.hypot(nx,ny);if(n<1e-6)return{x:0.7071,y:0.7071};return{x:nx/n,y:ny/n};}
function figureCurves(f){const out=[];for(const g of f.geodesics)out.push(geoSamples(g,g.a,g.b,64));for(let k=0;k<3;k++)if(f.orthogeodesics[k])out.push(geoSamples(f.orthogeodesics[k],f.feet[k][0].point,f.feet[k][1].point,48));return out;}
function hyperRightAngleMarks(f){return GTRIDiagram.rightAngleMarks(f,0.025);}
function rightAngleSVG(f,project,colour){return hyperRightAngleMarks(f).map(m=>{const pts=m.points.map(q=>{const p=project(q);return{x:p.x.toFixed(3),y:p.y.toFixed(3)};});return`<path data-right-angle="${m.key}" d="M${pts[0].x},${pts[0].y} L${pts[1].x},${pts[1].y} L${pts[2].x},${pts[2].y}" fill="none" stroke="${colour}" stroke-width="1.2"/>`;}).join('');}
function rotatePoint(p,deg){const a=deg*Math.PI/180,c=Math.cos(a),s=Math.sin(a);return{x:c*p.x-s*p.y,y:s*p.x+c*p.y};}
function angleDelta(g,a,b){const aa=Math.atan2(a.y-g.center.y,a.x-g.center.x),bb=Math.atan2(b.y-g.center.y,b.x-g.center.x);let d=(bb-aa)%(2*Math.PI);if(d<0)d+=2*Math.PI;const mid={x:g.center.x+g.radius*Math.cos(aa+d/2),y:g.center.y+g.radius*Math.sin(aa+d/2)};return d<=Math.PI?{start:aa,delta:d}:{start:aa,delta:d-2*Math.PI};}
function geoSamples(g,a,b,n=48){if(g.diameter)return Array.from({length:n+1},(_,i)=>({x:a.x+(b.x-a.x)*i/n,y:a.y+(b.y-a.y)*i/n}));const d=angleDelta(g,a,b);return Array.from({length:n+1},(_,i)=>({x:g.center.x+g.radius*Math.cos(d.start+d.delta*i/n),y:g.center.y+g.radius*Math.sin(d.start+d.delta*i/n)}));}
// ---- Klein view of a solved figure (page code): straight geodesics, hyperideal poles outside, truncated figure.
function kleinOfDisk(p){const r2=p.x*p.x+p.y*p.y;return 2/(1+r2);}
function kleinDisk(p){const k=2/(1+p.x*p.x+p.y*p.y);return{x:p.x*k,y:p.y*k};}
function kleinFigureSVG(f,rotation=0,exporting=true,theme='light'){
 // Same exact construction as the picker: straight geodesics, polar chords for the U feet, filled corners.
 const ink=theme==='dark'?'#e8ebef':'#27303a',accent=theme==='dark'?'#67b7ed':'#1769aa',measure=theme==='dark'?'#ff9b73':'#c65327',muted=theme==='dark'?'#a4abb5':'#78818c',bg=theme==='dark'?'#171a1f':'#ffffff';
 const c=kleinConstruction(f),w=640,h=640;
 const pts=[];for(const v of c.H){if(v.type!=='U')pts.push(v.point);else v.feet.forEach(z=>pts.push(z.x));}
 let R=1.12;for(const q of c.H)if(q.type==='U')R=Math.max(R,Math.min(1.5,Math.hypot(q.h.x,q.h.y)*1.03));
 const S=280,P=q=>({x:320+S*q.x,y:320-S*q.y}),texts=displayFigureTexts(f),layout=figureMeasurementPlacement(f,'klein',280,13,.1);
 const clip=(A,B,inside)=>{const dx=B.x-A.x,dy=B.y-A.y,a=dx*dx+dy*dy;if(a<1e-14)return'';const b=2*(A.x*dx+A.y*dy),cc=A.x*A.x+A.y*A.y-1,disc=b*b-4*a*cc,ts=[0,1];if(disc>=0)for(const t of[(-b-Math.sqrt(disc))/(2*a),(-b+Math.sqrt(disc))/(2*a)])if(t>1e-6&&t<1-1e-6)ts.push(t);ts.sort((x,y)=>x-y);let out='';for(let i=0;i+1<ts.length;i++){const m=(ts[i]+ts[i+1])/2,x=A.x+dx*m,y=A.y+dy*m,r=Math.hypot(x,y);if(!Number.isFinite(r))continue;if(inside&&r>1)continue;if(!inside&&(r<1||r>R))continue;const p1=P({x:A.x+dx*ts[i],y:A.y+dy*ts[i]}),p2=P({x:A.x+dx*ts[i+1],y:A.y+dy*ts[i+1]});out+=`<line x1="${p1.x.toFixed(2)}" y1="${p1.y.toFixed(2)}" x2="${p2.x.toFixed(2)}" y2="${p2.y.toFixed(2)}" ${inside?`stroke="${muted}" stroke-width="1.2"`:`stroke="${muted}" stroke-width=".9" stroke-dasharray="3 3" opacity=".6"`}/>`;}return out;};
 let body='';
 for(const L of c.lines){const ext=2.6,d={x:L.b.x-L.a.x,y:L.b.y-L.a.y},n=Math.hypot(d.x,d.y)||1,u={x:d.x/n,y:d.y/n},A={x:L.a.x-u.x*ext,y:L.a.y-u.y*ext},B={x:L.b.x+u.x*ext,y:L.b.y+u.y*ext};body+=clip(A,B,true)+clip(A,B,false);}
 for(const v of c.H)if(v.type==='U'&&v.feet.length>=2){const A=v.feet[0].x,B=v.feet[1].x;body+=`<line x1="${P(A).x.toFixed(2)}" y1="${P(A).y.toFixed(2)}" x2="${P(B).x.toFixed(2)}" y2="${P(B).y.toFixed(2)}" stroke="${accent}" stroke-width="1.8"/>`;}
 body+=`<polygon points="${c.corners.map(q=>{const t=P(q);return t.x.toFixed(2)+','+t.y.toFixed(2);}).join(' ')}" data-gtri-region-fill="1" fill-rule="nonzero" fill="${accent}" fill-opacity=".16" stroke="${accent}" stroke-width="2.2" stroke-linejoin="round"/>`;
 for(const v of c.H){if(v.type==='U')continue;const t=P(v.point);body+=v.type==='I'?`<circle cx="${t.x.toFixed(2)}" cy="${t.y.toFixed(2)}" r="4" fill="${accent}"/>`:`<circle cx="${t.x.toFixed(2)}" cy="${t.y.toFixed(2)}" r="4.5" fill="${bg}" stroke="${accent}" stroke-width="1.4"/>`;}
 for(const v of c.H)if(v.type==='U'){const t=P(v.h);body+=`<rect x="${(t.x-3).toFixed(2)}" y="${(t.y-3).toFixed(2)}" width="6" height="6" fill="${bg}" stroke="${accent}" stroke-width="1.4"/>`;}
 const pf=placementModelFigure(f,'klein'),put=(key,colour,at=null)=>{if(!at&&!layout.positions[key])return;const q=at||layout.positions[key];body+=HyperMathLabels.label({tex:displayFigureTex(f,key.length===1&&sideNames.includes(key)?sideNames.indexOf(key):vertexNames.indexOf(key),sideNames.includes(key)),text:texts[key],x:P(q).x.toFixed(3),y:P(q).y.toFixed(3),className:'figlabel',data:{label:key},colour,background:bg,centre:true});};
 for(const arc of figureAngleArcs(pf,.1)){const d=arc.map((q,i)=>{const p=P(q);return`${i?'L':'M'}${p.x.toFixed(2)},${p.y.toFixed(2)}`;}).join(' ');body+=`<path d="${d}" fill="none" stroke="${accent}" stroke-width="1.2"/>`;}
 for(let k=0;k<3;k++)put(vertexNames[k],f.pattern[k]==='U'?measure:accent,f.pattern[k]==='I'?angleLabelPoint(f,k,'klein',.1,{scale:280,fontSize:13}):null);for(let i=0;i<3;i++)put(sideNames[i],accent);
 body+=rightAngleSVG(f,q=>P(kleinDisk(q)),measure);
 const caption=`${f.pattern} · ${f.solutionType||(f.crossed?'crossed':'plain')} · Klein`,turned=q=>{const p=P(q),a=-rotation*Math.PI/180,c=Math.cos(a),s=Math.sin(a),x=p.x-320,y=p.y-320;return{x:320+c*x-s*y,y:320+s*x+c*y};};
 const marks=c.corners.concat(c.H.flatMap(v=>[v.point||v.h]),Object.values(layout.positions),[{x:-1,y:0},{x:1,y:0},{x:0,y:-1},{x:0,y:1}]).map(turned);
 let x0=40,y0=40,x1=600,y1=640;for(const p of marks){x0=Math.min(x0,p.x-24);y0=Math.min(y0,p.y-24);x1=Math.max(x1,p.x+24);y1=Math.max(y1,p.y+24);}
 const box=[x0,y0,x1-x0,y1-y0].map(x=>x.toFixed(2)).join(' ');
 return `<svg xmlns="http://www.w3.org/2000/svg" data-generator="HyperTrig" viewBox="${box}" role="img" aria-label="${caption} generalized triangle"><metadata>Generated by HyperTrig</metadata><title>${caption}</title><rect x="${x0.toFixed(2)}" y="${y0.toFixed(2)}" width="${(x1-x0).toFixed(2)}" height="${(y1-y0).toFixed(2)}" fill="${exporting?bg:'transparent'}"/><g transform="rotate(${-rotation} 320 320)"><circle cx="320" cy="320" r="280" fill="none" stroke="${ink}" stroke-width="1.5"/>${body}</g><text x="320" y="628" text-anchor="middle" fill="${muted}" font-size="14">${caption}</text></svg>`;
}
function drawSelected(){if(!solutions.length)return;const sol=solutions[selected],f=GTRI.figure({...sol,pattern:sol.internalPattern||sol.pattern});
 // The engine builds figures for patterns with a V vertex from the plain convention; record the solution's type for the schematic.
 f.solutionType=sol.type;f.crossingVertex=sol.crossingVertex;f.crossed=!!sol.crossed;f.displayQuantities=sol.crossed?GTRI.displayQuantities(sol):[...sol.quantities];currentFigure=f;renderFigure();renderGtriPanelDiagram();}

function syncExportAvailability(){for(const id of['svgBtn','tikzBtn'])$(id).disabled=!currentFigure;}
function renderFigure(){const host=$('view');syncExportAvailability();if(!currentFigure){const message=symbolicMode().active?'Enter numbers to draw':'Solve data to draw a generalized triangle';host.innerHTML=`<svg viewBox="0 0 640 640"><circle cx="320" cy="320" r="280" fill="none" stroke="currentColor" opacity=".25"/><text x="320" y="320" text-anchor="middle" fill="currentColor" opacity=".55">${message}</text></svg>`;return;}{const theme=document.documentElement.dataset.theme||'light';host.innerHTML=viewModel==='klein'?kleinFigureSVG(currentFigure,Number($('rotate').value),false,theme):figureSVG(currentFigure,Number($('rotate').value),false,theme);}HyperMathLabels.refresh(host);}
function displayFigureQuantities(f){return f.displayQuantities||GTRI.displayQuantities(f);}
function displayFigureTexts(f){const q=displayFigureQuantities(f),out={};for(let k=0;k<3;k++){const key=vertexNames[k],value=f.pattern[k]==='I'?fmtAngle(q[k]):fmt(q[k]);out[key]=`${key}=${value}`;}for(let i=0;i<3;i++){const key=sideNames[i];out[key]=`${key}=${Number.isFinite(q[3+i])?fmt(q[3+i]):'∞'}`;}return out;}
function displayFigureTex(f,k,side=false){const q=displayFigureQuantities(f);return `${HyperMathLabels.texName(side?sideNames[k]:vertexNames[k])} = ${texMathValue(q[k+(side?3:0)],!side&&f.pattern[k]==='I')}`;}
function placementModelFigure(f,model){if(model!=='klein')return f;const K=p=>p&&kleinDisk(p),straight=g=>({diameter:true,a:g.a&&K(g.a),b:g.b&&K(g.b)});return{...f,points:f.points.map(K),sides:f.sides.map(s=>({...s,a:K(s.a),b:K(s.b)})),geodesics:f.geodesics.map(straight),feet:f.feet.map(fs=>fs&&fs.map(x=>({...x,point:K(x.point)}))),orthogeodesics:f.orthogeodesics.map(g=>g&&straight(g))};}
function angleBisector(f,k){const at=f.points[k],rays=[];for(const side of f.sides){const ends=[side.a,side.b],end=ends.findIndex(q=>q&&Math.hypot(q.x-at.x,q.y-at.y)<1e-8);if(end>=0)rays.push(GTRIDiagram.diskCarrierTangent(f.geodesics[side.line],at,ends[1-end]));}if(rays.length!==2)return null;const a=Math.atan2(rays[0].y,rays[0].x),b=Math.atan2(rays[1].y,rays[1].x),d=Math.atan2(Math.sin(b-a),Math.cos(b-a));return{at,a,d};}
function angleLabelPoint(f,k,model,arcRadius=.1,metrics={}){
 const pf=placementModelFigure(f,model),bis=angleBisector(pf,k);if(!bis)return null;
 const scale=metrics.scale||280,fontSize=metrics.fontSize||13,text=String(displayFigureTexts(f)[vertexNames[k]]||vertexNames[k]),width=(text.length*fontSize*.38+4)/scale,height=fontSize*1.35/scale,a=bis.a+bis.d/2,u={x:Math.cos(a),y:Math.sin(a)},paths=[];
 for(const side of pf.sides){const ends=[side.a,side.b],end=ends.findIndex(q=>q&&Math.hypot(q.x-bis.at.x,q.y-bis.at.y)<1e-8);if(end<0)continue;const path=model==='klein'?[side.a,side.b]:geoSamples(pf.geodesics[side.line],side.a,side.b,64);paths.push(path);}
 for(let radius=arcRadius+.06;radius<=arcRadius+2.06;radius+=.02){
  const centre={x:bis.at.x+radius*u.x,y:bis.at.y+radius*u.y},box={x0:centre.x-width/2,x1:centre.x+width/2,y0:centre.y-height/2,y1:centre.y+height/2},cornerClearance=radius-(Math.abs(u.x)*width+Math.abs(u.y)*height)/2;
  if(cornerClearance<arcRadius)continue;
  let clear=true;for(const path of paths)for(let i=1;i<path.length;i++)if(GTRIDiagram.boxSegmentDistance(box,path[i-1],path[i])<=1e-9){clear=false;break;}
  if(clear)return centre;
 }
 const radius=arcRadius+2.06;return{x:bis.at.x+radius*u.x,y:bis.at.y+radius*u.y};
}
function figureMeasurementPlacement(f,model,scale,fontSize,arcRadius){const pf=placementModelFigure(f,model);return GTRIDiagram.figureLabelPlacement(pf,{scale,fontSize,arcRadius,texts:displayFigureTexts(f)});}
function figureRegionPath(f,sample){const out=[];for(const i of[0,2,1]){const side=f.sides[i];if(!side.a||!side.b)continue;let path=sample(f.geodesics[i],side.a,side.b);if(out.length){const p=out.at(-1),a=path[0],b=path.at(-1);if(Math.hypot(p.x-b.x,p.y-b.y)<Math.hypot(p.x-a.x,p.y-a.y))path.reverse();}out.push(...(out.length?path.slice(1):path));}return out;}
function figureAngleArcs(f,radius,count=32){const out=[];for(let k=0;k<3;k++)if(f.pattern[k]==='I'&&f.points[k]){const bis=angleBisector(f,k);if(!bis)continue;const{at,a,d}=bis;out.push(Array.from({length:count+1},(_,i)=>({x:at.x+radius*Math.cos(a+d*i/count),y:at.y+radius*Math.sin(a+d*i/count)})));}return out;}

