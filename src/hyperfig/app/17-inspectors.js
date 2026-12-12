// ---- Measurements: the panel, their live values, and their annotations on the figure ----
// A measured value and everything needed to annotate it, from the parents' resolutions.
function measureData(o){if(o.type==='image'&&o.sourceType==='measure')return resolve(o.id).data;const rs=o.parents.map(id=>resolve(id));const kind=measureKind(rs,o.mode||'auto');
 const labels=o.parents.map(id=>measureLabelOf(id));
 const out={kind,labels,value:null,detail:null};
 if(kind==='distance'||kind==='pointGeo'){const p=rs.find(r=>r.point),q=rs.find(r=>!r.point);
  if(q&&q.geo){const d=H.pointToGeodesic(p.point,q.geo);out.value=d.distance;out.perp=[p.point,d.foot];out.anchor=H.lerp(p.point,d.foot,.5);}
  else if(kind==='distance'&&rs[0].point&&rs[1].point){out.value=H.dist(rs[0].point,rs[1].point);out.segment=[rs[0].point,rs[1].point];out.anchor=centroid([rs[0].point,rs[1].point]);}
  else out.kind='unsupported';}
 else if(kind==='geoGeo'||(kind==='distance'&&rs.length===2&&rs.every(r=>r&&r.geo))){const cp=H.commonPerpendicular(rs[0].geo,rs[1].geo);out.value=cp.distance;if(cp.geodesic){out.segments=[H.geodesicSegmentSamples(cp.geodesic,cp.feet[0],cp.feet[1],24)];out.anchor=H.lerp(cp.feet[0],cp.feet[1],.5);out.note='no common perpendicular ('+cp.kind+')';}
  else{out.note='no common perpendicular ('+cp.kind+')';out.anchor=H.C();}}
 else if(kind==='angle'){let v=null,at=null;
  if(rs.length===3&&rs.every(r=>r.point)){const toward0=rs[0].point,at0=rs[1].point,toward1=rs[2].point,g0=H.geodesicFromPoints(at0,toward0),g1=H.geodesicFromPoints(at0,toward1),t0=H.tangentAt(g0,at0,toward0),t1=H.tangentAt(g1,at0,toward1),a=H.dot(t0,t1)/(H.abs(t0)*H.abs(t1));v=Math.acos(Math.max(-1,Math.min(1,a)));at=at0;out.tangents=[t0,t1];}
  else if(rs.length===3){const at0=rs.find(r=>r.point).point,curves=rs.filter(r=>!r.point),ts=curves.map(r=>curveTangent(r,at0));v=Math.acos(Math.max(-1,Math.min(1,H.dot(ts[0],ts[1])/(H.abs(ts[0])*H.abs(ts[1])))));at=at0;}
  else{const g=rs[0].geo,h=rs[1].geo,x=H.geodesicIntersection(g,h);
   // meet inside the disk (the centre counts)
   if(x&&!(H.abs(x)>1-1e-7)){const tang=gz=>{const sa=H.sampleGeodesic(gz,64);let i=0,best=Infinity;for(let k=0;k<sa.length;k++){const d2=H.abs(H.sub(sa[k],x));if(d2<best){best=d2;i=k;}}return H.unit(H.sub(sa[Math.min(sa.length-1,i+2)],sa[Math.max(0,i-2)]));};
    const t1=tang(g),t2=tang(h);v=Math.acos(Math.max(-1,Math.min(1,H.dot(t1,t2)/(H.abs(t1)*H.abs(t2)))));v=Math.min(v,Math.PI-v);at=x;}}
  if(v===null)out.kind='unsupported';else{out.value=v;out.at=at;out.anchor=at;
   // each tangent from the geodesic's own parametrisation, pointing away from the vertex (an arc is drawn there)
   if(!rs.every(r=>r.point))out.tangents=rs.filter(r=>r.geo).map(r=>{const sa=H.sampleGeodesic(r.geo,64);const q=H.C(at.x+1e-6,at.y);let i=0,best=Infinity;for(let k=0;k<sa.length;k++){const d2=H.abs(H.sub(sa[k],at));if(d2<best){best=d2;i=k;}}
    return H.unit(H.sub(sa[Math.min(sa.length-1,i+2)],sa[Math.max(0,i-2)]));});out.tangents=directedAngleTangents(o,at,out.tangents);out.tangents=gtriAngleTangents(o,at,out.tangents);out.arcRadiusMm=angleArcRadiusMm(o);out.arcRadius=out.arcRadiusMm/30;out.arc=angleArc(at,out.tangents,out.arcRadius);}}
 else if(kind==='area'){const v=rs[0].points;out.value=H.polygonArea(v);out.perimeter=H.polygonPerimeter(v);out.sum=H.polygonAngles(v).reduce((a,b)=>a+b,0);out.anchor=centroid(v.filter(q=>H.abs(q)<1));out.points=v;}
 else if(kind==='length'){const r=rs[0],a=r.from||(r.geo&&r.geo.endpoints[0]),b=r.to||(r.geo&&r.geo.endpoints[1]);
  if(r.kind==='ray'){out.value=Infinity;out.segment=[r.from,r.to];out.anchor=centroid([r.from,r.to]);out.path=r.points;}
  else if(r.geo&&a&&b){out.value=H.dist(a,b);out.segment=[a,b];out.anchor=centroid([a,b]);out.path=H.geodesicSegmentSamples(r.geo,a,b,24);}
  else if(r.points){out.value=H.polygonPerimeter(r.points);out.anchor=centroid(r.points);out.points=r.points;}
  else out.kind='unsupported';}
 if(o.gtriValue!==undefined)out.value=o.gtriValue;
 return out;}
// Point-defined curves pick the ray toward the named vertex of the construction,
// not the arbitrary orientation of the sampled geodesic. Other angle measurements keep their old sector.
function directedAngleTangents(o,at,fallback){
 const curves=o.parents.map(id=>objectById(id)).filter(g=>g&&g.type==='geodesic');if(curves.length!==2)return fallback;
 const out=[];for(const g of curves){if(g.parents.length!==2)return fallback;
  const a=resolve(g.parents[0])&&resolve(g.parents[0]).point,b=resolve(g.parents[1])&&resolve(g.parents[1]).point;if(!a||!b)return fallback;
  const da=H.dist(a,at),db=H.dist(b,at);if((da<1e-8)===(db<1e-8))return fallback;
  const other=da<1e-8?b:a,carrier=resolve(g.id).geo;
  // The carrier is an orthogonal circle or a diameter, so its exact tangent needs no sampling.
  let tangent=carrier.diameter?H.unit(H.sub(carrier.endpoints[1],carrier.endpoints[0])):H.unit(H.perp(H.sub(at,carrier.c)));if(H.dot(tangent,H.sub(other,at))<0)tangent=H.scale(tangent,-1);out.push(tangent);
 }return out;
}
function gtriAngleTangents(o,at,tangents){if(!o.groupId||tangents.length!==2)return tangents;const controller=objectById(o.groupId),area=controller&&state.objects.find(x=>x.groupId===controller.id&&x.partKey==='area');if(!area)return tangents;const points=resolve(area.id).points.filter(z=>H.abs(z)<1-1e-7),target=centroid(points.length?points:resolve(area.id).points),dir=H.unit(H.sub(target,at));if(H.abs(dir)<.5)return tangents;let best=tangents,bestScore=-Infinity;for(const mask of[0,1,2,3]){const u=mask&1?H.neg(tangents[0]):tangents[0],v=mask&2?H.neg(tangents[1]):tangents[1],bisector=H.unit(H.add(u,v)),score=H.dot(bisector,dir);if(score>bestScore){bestScore=score;best=[u,v];}}return best;
}
function labelDisplay(o){const specific=o&&o.valueDisplay;return specific==='decimal'||specific==='exact'?specific:(state.valueLabels==='decimal'?'decimal':'exact');}
// The text the panel and the annotation show.
// A measurement's text with its maths in $...$: what the figure and the panel show with symbols (π, ∠, ∞) is
// \pi, \angle, \infty in LaTeX, and a name (d(A,B)) is \operatorname{d}(A,B). Names are built here, not rewritten.
// The plain-value path: panel rows and status line keep plain text (spaces and Unicode included). angles are shown
// in degrees-style decimals along with the other exact readings, never as a \frac in the status line.
function gtriPlainMeasurement(o,d,decimals=state.decimals){const value=d.kind==='angle'?formatAngle(d.value,decimals,state.angleUnit).text:Number.isFinite(d.value)?Number(d.value).toFixed(decimals):'∞';return `${o.gtriName} = ${value}`;}
function gtriTexMeasurement(o,d,decimals=state.decimals){const i=GTRI_VERTEX_NAMES.indexOf(o.gtriName),name=i>=0?GTRI_TEX_NAMES[i]:o.gtriName,value=d.kind==='angle'?formatAngle(d.value,decimals,state.angleUnit).body:Number.isFinite(d.value)?Number(d.value).toFixed(decimals):'\\infty';return `$${name} = ${value}$`;}
function measureText(o,d,decimals=state.decimals){
 if(d.kind==='area')return `area = ${annotationText(null,'area',d.value,decimals,null,state.angleUnit,labelDisplay(o)).text} (perimeter ${Number.isFinite(d.perimeter)?d.perimeter.toFixed(decimals):'∞'}, ∠sum ${Number.isFinite(d.sum)?formatAngle(d.sum,decimals,state.angleUnit).text:'∞'})`;
 if(d.value===null||!Number.isFinite(d.value))return d.note||'unsupported selection';
 return o.gtriName?gtriPlainMeasurement(o,d,decimals):`${measurementName(d.kind,d.labels)} = ${annotationText(null,d.kind,d.value,decimals,null,state.angleUnit,labelDisplay(o)).text}`;}
// An exact value as LaTeX maths when it is exact, else a decimal; π/3 and ∞ use the maths font too.
function texExact(v,decimals=state.decimals){if(!Number.isFinite(v))return v===Infinity?'$\\infty$':String(v);const t=exactTex(v,decimals);return exactValue(v)?(t==='π'?'$\\pi$':'$'+t+'$'):t;}
// What a measurement calls a parent: a point's label, else a short name (g1, g2, P1, ...) from a stable list of
// the scene's non-point objects, in creation order.
function measureLabelOf(id){const x=objectById(id);if(!x)return '?';if(x.type==='point')return x.label||'P';
 const same=state.objects.filter(o=>o.type===x.type);const n=same.indexOf(x)+1;
 return x.type==='geodesic'?`g${n}`:x.type==='polygon'?`P${n}`:x.type==='circle'?`c${n}`:(x.label||x.type[0].toUpperCase()+n);}
function measurementObjects(){return state.objects.filter(o=>o.type==='measure'||o.sourceType==='measure');}
function renderMeasurements(){const host=$('measureList');if(!host)return;host.replaceChildren();
 const ms=measurementObjects();
 if(!ms.length){host.innerHTML='<div class="small">No measurements yet.</div>';return;}
 for(const o of ms){const d=measureData(o),row=document.createElement('div');row.className='mrow'+(selected.has(o.id)?' selected':'');row.dataset.measure=o.id;
  const main=document.createElement('div');main.className='mrow-main';
  const name=document.createElement('span');name.className='mname';name.title=d.labels.join(', ');
  const n=o.gtriName||measurementName(d.kind,d.labels);
  if(n)name.textContent=n+' = ';else name.style.display='none'; // plain text: d(A,B), ∠(g1,g2), area(P1)
  const val=document.createElement('span');val.className='mval';val.textContent=o.gtriName?(d.kind==='angle'?formatAngle(d.value,state.decimals,state.angleUnit).text:Number.isFinite(d.value)?Number(d.value).toFixed(state.decimals):'∞'):annotationText(null,d.kind,d.value,state.decimals,null,state.angleUnit,labelDisplay(o)).text;
  main.append(name,val);
  if(d.kind==='area'){const extra=document.createElement('span');extra.className='mval small';extra.textContent=` (perimeter ${Number.isFinite(d.perimeter)?d.perimeter.toFixed(state.decimals):'∞'}, ∠sum ${Number.isFinite(d.sum)?formatAngle(d.sum,state.decimals,state.angleUnit).text:'∞'})`;main.appendChild(extra);}
  const refs=document.createElement('div');refs.className='small mrefs';refs.textContent=(o.parents.map(id=>{const x=objectById(id);return x?(x.label||x.label||x.id):'?';}).join(' · '))+'  ·  '+(d.kind==='unsupported'?'cannot be measured':d.kind);
  const tools=document.createElement('div');tools.className='mtools';
  const show=document.createElement('label');show.className='mshow';const cb=document.createElement('input');cb.type='checkbox';cb.className='measure-show';cb.dataset.id=o.id;cb.checked=!!o.show;cb.title='Show this measurement on the figure';cb.onchange=()=>{const b=snapshot();o.show=cb.checked;commit(b);};
  show.append(cb,document.createTextNode(' show'));
  const nm=document.createElement('label');nm.className='mshow';const cb2=document.createElement('input');cb2.type='checkbox';cb2.className='measure-name';cb2.dataset.id=o.id;cb2.checked=!!o.annotateName;cb2.title='Show "name = value" instead of the value alone';cb2.onchange=()=>{const b=snapshot();o.annotateName=cb2.checked;commit(b);};
  nm.append(cb2,document.createTextNode(' name'));
  const del=document.createElement('button');del.type='button';del.className='iconbtn measure-del';del.dataset.id=o.id;del.title='Delete this measurement';del.setAttribute('aria-label','Delete measurement');del.textContent='✕';del.onclick=()=>{const b=snapshot();deleteObject(o.id);commit(b);};
  tools.append(show,nm,del);row.append(main,refs,tools);
  row.onclick=ev=>{if(ev.target.tagName==='INPUT'||ev.target.tagName==='BUTTON'||ev.target.tagName==='LABEL')return;selected=new Set([o.id]);schedule();};
  row.onkeydown=ev=>{if(ev.key==='Delete'){ev.preventDefault();const b=snapshot();deleteObject(o.id);commit(b);}};
  row.tabIndex=0;host.appendChild(row);}}
// Drags call this: the panel and the shown annotations follow every move.
function refreshMeasurements(){renderMeasurements();}
$('showAllMeasurements').onclick=()=>{const before=snapshot();for(const o of measurementObjects())o.show=true;commit(before);message('All measurements are shown on the figure.');};
// ---- Annotations on the figure ----
function annotationPaint(o){return objectPaint({style:'measurement',override:o&&o.override});}
// An annotation's label sits just past its mark: a short offset along the mark's direction (a segment's midpoint,
// an angle's bisector), so two annotations at one vertex do not overlap.
function offsetPast(o,anchor){if(!anchor)return anchor;let dir=null;
 if(o.type==='measure'){const d=measureData(o);if(d.segment)dir=H.unit(H.sub(d.segment[1],d.segment[0]));else if(d.arc){const a0=d.arc[0],a1=d.arc[d.arc.length-1];dir=H.unit(H.add(H.sub(a0,d.at),H.sub(a1,d.at)));}else if(d.path&&d.path.length>2){dir=H.unit(H.sub(d.path[d.path.length-1],d.path[0]));}
 else if(d.points){dir=H.unit(H.sub(d.anchor,centroid(d.points)));}} // inside the figure: the label's east anchor stays in
 if(!dir||!(H.abs(dir)>0.5))dir=H.C(Math.cos(-Math.PI/4),Math.sin(-Math.PI/4));
 const step=0.07;return H.C(anchor.x+dir.x*step,anchor.y+dir.y*step);}
function drawAnnotation(o,group,d){const paint=annotationPaint(o);const ink=paint.stroke,w=paint['stroke-width']||.6;// a measurement's own mark is not a pick target: it spans what it measures, and a click there is a click on that object
 const attrs={class:'annotation',stroke:ink,'stroke-width':w,'stroke-dasharray':paint['stroke-dasharray'],fill:'none'};
 // the annotation's text is LaTeX: the drawing keeps a copy of the source (an export carries it), and what the reader
 // sees is its typesetting, placed over the canvas at the same point
 const labelAt=(s,txt,isTex)=>{if(!Number.isFinite(s.x))return;const t=el('text',{x:s.x+6,y:s.y-6,fill:ink,'font-size':paint.labelSize||12,class:'label annotation-label measure-label','data-id':o.id,'data-owner':o.id,'data-label':'1','data-annotation':'1'},group);t.textContent=isTex?String(txt.tex!=null?txt.tex:txt):String(txt); // what an export carries
  const layer=$('labelLayer');if(isTex&&layer){const div=document.createElement('div');div.className='tex-overlay tex-measure';div.dataset.id='annot-'+o.id;div.dataset.measure='1';div.dataset.measureLabel=o.id;div.dataset.annotation='1';div.dataset.sx=String(s.x+6);div.dataset.sy=String(s.y-6);div.style.fontSize=(paint.labelSize||12)+'px';div.style.color=ink;div.title='Drag to move the value; double-click to reset its position';if(applyKatex(div,{tex:txt.tex!=null?txt.tex:String(txt),color:ink})===null){t.style.visibility='hidden';t.style.stroke='none';}layer.appendChild(div);bindMeasurementLabel(div,o);}};
 if(d.kind==='unsupported')return;
 const shape=[];
 if((d.kind==='length')&&d.path)shape.push(d.path);
 if(d.kind==='distance'&&d.perp)shape.push(H.geodesicSegmentSamples(H.geodesicFromPoints(d.perp[0],d.perp[1]),d.perp[0],d.perp[1],24));
 if(d.kind==='distance'&&d.segment)shape.push(H.geodesicSegmentSamples(H.geodesicFromPoints(d.segment[0],d.segment[1]),d.segment[0],d.segment[1],24));
 if(d.kind==='geoGeo'&&d.segments)shape.push(...d.segments);
 if(d.kind==='angle'){shape.push(...angleDecorationPaths(d,paint.marks));}
 if(d.kind==='area'&&d.points){shape.push(polygonGeodesicOutline(d.points,'disk'));}
 for(const s2 of shape){const dd=pathD(s2,d.kind==='area',state.view.model==='klein');if(dd)el('path',{...attrs,d:dd,class:'annotation'+((d.kind==='area'||d.kind==='angle')?' accent':''),fill:d.kind==='area'?ink:'none','fill-opacity':d.kind==='area'?.08:undefined},group);}
 labelAt(measurementLabelPoint(o,d,state.view.model,false,true),o.gtriName?{text:gtriPlainMeasurement(o,d),tex:gtriTexMeasurement(o,d)}:{text:annotationText(null,d.kind,d.value,state.decimals,null,state.angleUnit,labelDisplay(o)).text,tex:annotationText(o,d.kind,d.value,state.decimals,d.labels,state.angleUnit,labelDisplay(o)).tex},true);}
// A small circular arc at a vertex between the two tangents, as a polyline in disk coordinates (Euclidean arc around
// the vertex; the drawing is small, so this reads as an angle mark).
const DEFAULT_ANGLE_ARC_MM=6;
function angleArcRadiusMm(o){const raw=o.arcRadius===undefined?state.styles.styles.measurement.arcRadius:o.arcRadius,n=typeof raw==='number'?raw:val(raw);return Number.isFinite(n)?Math.max(2,Math.min(30,n)):DEFAULT_ANGLE_ARC_MM;}
function angleArc(at,tangents,radius=0.2){if(!at||!tangents||tangents.length<2)return[];
 const u=H.unit(tangents[0]),v=H.unit(tangents[1]);const a0=Math.atan2(u.y,u.x);let delta=Math.atan2(v.y,v.x)-a0;delta=Math.atan2(Math.sin(delta),Math.cos(delta));
 const n=24,scale=radius;return[Array.from({length:n+1},(_,i)=>{const a=a0+delta*i/n;const q=H.C(at.x+scale*Math.cos(a),at.y+scale*Math.sin(a));return H.abs(q)>0.999?H.scale(q,0.999/H.abs(q)):q;})];}
function angleDecorationPaths(d,mode){const base=(d.arc||[])[0]||[];if(!base.length)return[];if(mode==='arc2'||mode==='arc3'){const count=mode==='arc3'?3:2;return Array.from({length:count},(_,i)=>base.map(z=>H.add(d.at,H.scale(H.sub(z,d.at),1+.3*i))));}
 if(mode==='tick1'||mode==='tick2'){const positions=mode==='tick2'?[.43,.57]:[.5],len=(d.arcRadius||.2)*.28;return positions.map(f=>{const p=base[Math.round(f*(base.length-1))],u=H.unit(H.sub(p,d.at));return[H.sub(p,H.scale(u,len)),H.add(p,H.scale(u,len))];});}return[base];}
// Nine points beyond the arc's fixed radius, at its actual angular midpoint.
function angleLabelPoint(d,ratio=1){
 if(!d.at)return d.anchor;const branch=d.arc&&d.arc.length?d.arc[0]:[],mid=branch[Math.floor(branch.length/2)];if(!mid)return d.anchor;
 const radial=H.unit(H.sub(mid,d.at)),base=((d.arcRadius||0.2)+(9*2.54/72)/3)*ratio;
 return H.add(d.at,H.scale(radial,base));
}
// Default labels keep their paper size. Dragged labels carry {x,y} in the measurement's current Euclidean disk
// frame. The angle bisector turns with either arm; lengths use their segment; areas use their centroid's axes.
function defaultMeasurementLabelPoint(o,d,tex){const ratio=tex?1:(3*96/2.54)/state.view.scale;return d.kind==='angle'?angleLabelPoint(d,ratio):offsetPast(o,d.anchor);}
function measurementLabelFrame(o,d){let origin=d.anchor||H.C(),u=H.C(1,0);
 if(d.kind==='angle'&&d.at){origin=d.at;const branch=d.arc&&d.arc[0]||[];if(branch.length>1){const a=H.unit(H.sub(branch[0],d.at)),b=H.unit(H.sub(branch[branch.length-1],d.at));u=H.unit(H.add(a,b));if(!(H.abs(u)>.5))u=a;}}
 else{let ends=d.segment||(d.perp)||(d.segments&&d.segments[0]&&[d.segments[0][0],d.segments[0][d.segments[0].length-1]])||(d.path&&d.path.length>1&&[d.path[0],d.path[d.path.length-1]]);if(ends)u=H.unit(H.sub(ends[1],ends[0]));}
 if(!(H.abs(u)>.5))u=H.C(1,0);return{origin,u,v:H.perp(u)};}
function measurementLabelOffsetFromPoint(o,d,p){const f=measurementLabelFrame(o,d),q=H.sub(p,f.origin);return{x:H.dot(q,f.u),y:H.dot(q,f.v)};}
function estimatedLabelBox(o,d,p,tex,extra=0){const text=o.gtriName?o.gtriName:measureText(o,d),font=o.style==='measurement'||o.type==='measure'?(annotationPaint(o).labelSize||12):12,scale=tex?(3*96/2.54):state.view.scale,w=(String(text).length*font*.58+12)/scale,h=(font*1.35)/scale;return{x0:p.x-extra,x1:p.x+w+extra,y0:p.y-h-extra,y1:p.y+font*.25/scale+extra};}
function avoidDefaultLabelCollision(o,d,p,tex){if(o.labelOffset||o.labelPosition)return p;const scale=tex?(3*96/2.54):state.view.scale,scope=state.objects.filter(x=>x.type==='measure'&&x.show&&x.visible&&layerOK(x)),same=scope.filter(x=>x.id!==o.id&&state.objects.indexOf(x)<state.objects.indexOf(o)&&!x.labelOffset&&!x.labelPosition&&measureData(x).kind!=='unsupported'&&H.abs(H.sub(defaultMeasurementLabelPoint(x,measureData(x),tex),p))<1e-8);if(!same.length)return p;const width=Math.max(...[o,...same].map(x=>estimatedLabelBox(x,x===o?d:measureData(x),p,tex).x1-p.x));return H.C(p.x+same.length*(width+6/scale),p.y);}
function measurementLabelPoint(o,d,model,tex,screen=false){let p=avoidDefaultLabelCollision(o,d,defaultMeasurementLabelPoint(o,d,tex),tex);if(o.labelOffset){const f=measurementLabelFrame(o,d);p=H.add(f.origin,H.add(H.scale(f.u,o.labelOffset.x),H.scale(f.v,o.labelOffset.y)));}else if(o.labelPosition)p=o.labelPosition;return screen?toScreen(p):modelPoint(p);}
// ---- Text objects, page side: the inline editor, placement, and the panel/menu controls ----------------------
// Each text control edits one property of one object as a single undo step; the context menu edits the whole
// selection through the same functions.
function editObject(o,fn){const b=snapshot();fn(o);commit(b);}
function resetLabelPositions(ids){const before=snapshot();for(const o of ids.map(objectById).filter(Boolean)){delete o.labelPosition;delete o.labelOffset;}commit(before);schedule();}
function appendResetLabelPosition(root,targets){if(!targets.some(o=>o.type==='measure'||o.label||o.labelOffset))return;const b=document.createElement('button');b.type='button';b.id='resetLabelPosition';b.className='wide small';b.textContent='Reset label position';b.disabled=!targets.some(o=>o.labelPosition||o.labelOffset);b.onclick=()=>resetLabelPositions(targets.map(o=>o.id));root.appendChild(b);}
function appendAngleArcRadiusControl(root,targets){const angles=targets.filter(o=>o.type==='measure'&&measureData(o).kind==='angle');if(!angles.length)return;const values=[...new Set(angles.map(angleArcRadiusMm))],row=document.createElement('label');row.className='ovrow';row.textContent='Arc radius (mm)';const input=document.createElement('input');input.type='text';input.id='arcRadius';input.min='2';input.max='30';input.step='0.5';input.setAttribute('aria-label','Arc radius (mm)');input.value=values.length===1?values[0]:'';input.placeholder=values.length===1?String(values[0]):'multiple';input.onchange=()=>{try{const before=snapshot(),expr=H.parseExpr(input.value),n=val(expr);if(!Number.isFinite(n))throw Error('Arc radius must be finite');for(const o of angles)o.arcRadius=expr;commit(before);}catch(e){message(e.message,true);}};row.appendChild(input);root.appendChild(row);}
function regularPolygonDescription(o){
 if(o?.type!=='polygon')return null;const r=resolve(o.id),points=r?.points||[],n=points.length;if(n<3)return null;
 if(o.regular)return`Regular, ${o.n||n} sides`;
 // Older regular polygons predated the metadata flag. Recognize an ordinary finite one
 // from its common hyperbolic circumradius and interior angles, without changing its data.
 if(points.some(z=>Math.abs(H.abs(z)-1)<1e-8))return null;
 const[a,b,c]=points,A=2*(b.x-a.x),B=2*(b.y-a.y),C=2*(c.x-a.x),D=2*(c.y-a.y),u=b.x*b.x+b.y*b.y-a.x*a.x-a.y*a.y,v=c.x*c.x+c.y*c.y-a.x*a.x-a.y*a.y,det=A*D-B*C;if(Math.abs(det)<1e-10)return null;
 const centre=H.C((u*D-v*B)/det,(A*v-C*u)/det),radius=H.dist(centre,a);if(!Number.isFinite(radius))return null;
 const angles=H.polygonAngles(points),regular=points.every(z=>Math.abs(H.dist(centre,z)-radius)<2e-8)&&angles.every(angle=>Math.abs(angle-angles[0])<2e-8);return regular?`Regular, ${n} sides`:null;
}
function updateObjectList(){const root=$('objectList');root.replaceChildren();const add=o=>{const row=document.createElement('div');row.className='obj'+(selected.has(o.id)?' selected':'');row.dataset.id=o.id;const name=document.createElement('span');name.className='name';name.textContent=o.label||isoObjectName(o);const kind=document.createElement('span');kind.className='kind';kind.textContent=o.type==='isometry'?ISOMETRY_TYPES[o.mode]:regularPolygonDescription(o)||o.type;const eye=toggle(o.visible?'◉':'○',()=>{const before=snapshot();o.visible=!o.visible;commit(before);});row.append(name,kind,eye);row.onclick=ev=>{if(ev.target.tagName==='BUTTON')return;selected=new Set(selectionUnits([o.id]));showTab('selection');schedule();};return row;};
 const grouped=o=>{if(o.type!=='group')return add(o);const box=document.createElement('details');box.className='obj-group';box.open=true;box.dataset.groupId=o.id;const summary=document.createElement('summary');summary.className='obj'+(selectionUnits([o.id]).every(id=>selected.has(id))?' selected':'');summary.appendChild(document.createTextNode(`${groupName(o.id)} (${o.parents.length} member${o.parents.length===1?'':'s'})`));summary.onclick=ev=>{if(ev.target.tagName==='BUTTON')return;selected=new Set(selectionUnits([o.id]));schedule();};summary.appendChild(toggle(o.visible?'◉':'○',()=>{const before=snapshot();o.visible=!o.visible;for(const id of groupDescendants(o.id)){const part=objectById(id);if(part)part.visible=o.visible;}commit(before);}));box.appendChild(summary);for(const parent of o.parents){const child=objectById(parent);if(child)box.appendChild(grouped(child));}return box;};
 const defs=state.objects.filter(o=>o.type==='isometry');if(defs.length){const title=document.createElement('h3');title.textContent='Isometries';root.appendChild(title);defs.forEach(o=>root.appendChild(add(o)));const other=document.createElement('h3');other.textContent='Scene objects';root.appendChild(other);}for(const o of state.objects)if(o.type!=='isometry'&&!groupAncestry(o.id).length)root.appendChild(grouped(o));}
function allTextTargets(){return contextIds().map(objectById).filter(o=>o&&o.type==='text');}
// The placement of a text object: its own point (screen and model coordinates), or the place its pin gives it.
function textPosition(o){if(!o)return null;
 if(o.pin&&o.pin.target&&objectById(o.pin.target)){const pl=textPlacement(o,{point:id=>{const r=resolve(id);return r&&r.point?r.point:null;},curve:(id,t)=>{const r=resolve(id);const s=r?samplesFor(r)[0]:null;if(!s||!s.length)return null;const i=Math.max(0,Math.min(s.length-2,Math.round(t*(s.length-1))));const p=s[i],q=s[Math.min(s.length-1,i+1)];return{point:p,tangent:H.unit(H.sub(q,p))};}});
  return pl?{point:pl.point}:null;}
 return {point:H.C(val(o.x),val(o.y))};}
// The control data a text object carries, with the defaults new text starts from.
function textProps(o){return {text:String(o.text??''),math:!!o.math,fs:o.fs||'normal',align:textAlign(o),pin:o.pin||null};}
// The inline editor: a textarea over the canvas at the object's place, typeset underneath as it changes. Enter
// finishes, Shift+Enter is a new line, Escape cancels. A new text object exists only when it is finished.
let textEditor=null;
function openTextEditor(o,isNew){closeTextEditor();
 const pos=textPosition(o);if(!pos)return;const s=toScreen(pos.point);if(!Number.isFinite(s.x)||!Number.isFinite(s.y))return;
 const wrap=document.createElement('div');wrap.id='textEditor';wrap.className='tex-editor';wrap.dataset.id=o.id;
 const ta=document.createElement('textarea');ta.id='textEditorInput';ta.className='tex-input';ta.spellcheck=false;ta.setAttribute('aria-label','Text (LaTeX; $x^2$ for maths)');
 ta.value=textProps(o).text;wrap.appendChild(ta);
 const view=document.createElement('div');view.id='textEditorView';view.className='tex-preview';wrap.appendChild(view);
 $('canvasWrap').appendChild(wrap);
 const place=()=>{const size=textSize(o);wrap.style.left=s.x+'px';wrap.style.top=s.y+'px';wrap.style.fontSize=size.px+'px';
  wrap.style.textAlign=textAlign(o);wrap.dataset.align=textAlign(o);ta.style.fontSize=size.px+'px';};
 place();
 const preview=()=>{const props={text:ta.value,math:o.math,fs:o.fs,align:o.align};applyKatex(view,{content:props.text,math:props.math,color:styleColor(o.style||'main')});};
 preview();
 // Tab in the editor inserts two spaces rather than leaving it
 ta.addEventListener('input',preview);
 ta.addEventListener('keydown',ev=>{if(ev.key==='Escape'){ev.preventDefault();ev.stopPropagation();cancelTextEditor();return;}
  if(ev.key==='Enter'&&!ev.shiftKey){ev.preventDefault();ev.stopPropagation();finishTextEditor();return;}
  if(ev.key==='Enter'&&ev.shiftKey){ev.preventDefault();const t=ta;const i=t.selectionStart;t.value=t.value.slice(0,i)+'\n'+t.value.slice(t.selectionEnd);t.selectionStart=t.selectionEnd=i+1;preview();return;}
  if(ev.key==='Tab'){ev.preventDefault();const t=ta,i=t.selectionStart;t.value=t.value.slice(0,i)+'  '+t.value.slice(t.selectionEnd);t.selectionStart=t.selectionEnd=i+2;preview();return;}
  ev.stopPropagation();});
 // a click anywhere else finishes it (a pointer down outside the editor)
 const outside=ev=>{if(!wrap.contains(ev.target))finishTextEditor();};
 document.addEventListener('pointerdown',outside,true);
 textEditor={o,isNew,wrap,ta,place,preview,outside,before:isNew?null:snapshot()};
 ta.focus();ta.setSelectionRange(ta.value.length,ta.value.length);}
function closeTextEditor(){if(!textEditor)return;document.removeEventListener('pointerdown',textEditor.outside,true);textEditor.wrap.remove();textEditor=null;}
function finishTextEditor(){if(!textEditor)return;const ed=textEditor;const text=ed.ta.value;closeTextEditor();
 if(ed.isNew){if(!text.trim()){selected=new Set();render();return;}const b=snapshot();commit(b);ed.o.text=text;commit(b);selected=new Set([ed.o.id]);render();statusHint('Text added: drag it on the figure, or edit it in the Selection panel.');return;}
 if(text!==String(ed.o.text)){const b=ed.before;ed.o.text=text;commit(b);}render();}
function cancelTextEditor(){if(!textEditor)return;const ed=textEditor;closeTextEditor();
 if(ed.isNew){const i=state.objects.indexOf(ed.o);if(i>=0)state.objects.splice(i,1);selected=new Set();render();}
 else{restore(ed.before);}}
// The Text tool: a click anywhere on the canvas (inside or outside the disk) starts a text object there.
function textClick(ev){const p=pointerPos(ev),z=fromScreen(p);const b=snapshot();const o=newObject('text',{x:H.Num(z.x),y:H.Num(z.y),text:'',math:false,fs:'normal',align:'left',pin:null,visible:true});
 selected=new Set([o.id]);autoFit=false;render();openTextEditor(o,true);statusHint('Type the text (LaTeX; $x^2$ for maths). Enter finishes, Shift+Enter is a new line, Escape cancels.');}
// Pin a text object to an object: a point (anchored at it) or a curve (along it at a parameter). Pinning keeps the
// text where it is seen: a point's offset, or a curve's parameter and signed distance, are taken from its place now.
function pinTextTo(o,target){const t=target&&objectById(target);if(!t)return null;const r=resolve(t.id),now=textPosition(o);
 if(!r||!now)return null;
 if(r.point){const d=H.sub(now.point,r.point);return {kind:'point',target:t.id,offset:{x:d.x,y:d.y}};}
 const branch=samplesFor(r)[0];if(!branch||!branch.length)return null;
 let i=0,best=Infinity;for(let k=0;k<branch.length;k++){const d=H.abs(H.sub(branch[k],now.point));if(d<best){best=d;i=k;}}
 const t2=branch.length>1?i/(branch.length-1):0.5;const q=textPlacement({pin:{kind:'curve',target:t.id,t:t2,offset:0}},{curve:(id,f)=>{const br=samplesFor(resolve(id))[0];const j=Math.max(0,Math.min(br.length-2,Math.round(f*(br.length-1))));return{point:br[j],tangent:H.unit(H.sub(br[Math.min(br.length-1,j+1)],br[j]))};}});
 const n=q?{x:-q.tangent.y,y:q.tangent.x}:{x:0,y:1};const off=H.dot(H.sub(now.point,q?q.point:branch[i]),n);
 return {kind:'curve',target:t.id,t:t2,offset:off};}
// The text controls: in the Selection panel ('inspector') or as the entries of the context menu's Text submenu.
function textControls(root,o,where){const b=()=>snapshot();
 const lab=document.createElement('label');lab.textContent='Text (LaTeX)';const ta=document.createElement('textarea');ta.className='wide texprop';ta.id='textContent';ta.rows=2;ta.value=String(o.text??'');ta.spellcheck=false;
 ta.addEventListener('change',()=>{editObject(o,x=>{x.text=ta.value;});});
 lab.appendChild(ta);root.appendChild(lab);
 const mathRow=document.createElement('label');mathRow.className='ovrow';const mathBox=document.createElement('input');mathBox.type='checkbox';mathBox.id='textMath';mathBox.checked=!!o.math;mathBox.onchange=()=>editObject(o,x=>{x.math=mathBox.checked;});mathRow.append(mathBox,document.createTextNode(' display formula (no $$)'));
 root.appendChild(mathRow);
 const sizeRow=document.createElement('label');sizeRow.className='ovrow';sizeRow.textContent='Size';const sizeSel=document.createElement('select');sizeSel.id='textSize';
 for(const [key,v] of Object.entries(TEXT_SIZES)){const op=document.createElement('option');op.value=key;op.textContent=key+' ('+v.px+'px)';sizeSel.appendChild(op);}
 sizeSel.value=o.fs||'normal';{const apply=()=>editObject(o,x=>{x.fs=sizeSel.value;});sizeSel.onchange=apply;sizeSel.oninput=apply;}sizeRow.appendChild(sizeSel);root.appendChild(sizeRow);
 const alignRow=document.createElement('label');alignRow.className='ovrow';alignRow.textContent='Align';const alignSel=document.createElement('select');alignSel.id='textAlign';
 for(const a of TEXT_ALIGN){const op=document.createElement('option');op.value=a;op.textContent=a;alignSel.appendChild(op);}
 alignSel.value=textAlign(o);{const apply=()=>editObject(o,x=>{x.align=alignSel.value;});alignSel.onchange=apply;alignSel.oninput=apply;}alignRow.appendChild(alignSel);root.appendChild(alignRow);
 // colour: the object's style, as every other object's is chosen
 const colRow=document.createElement('label');colRow.className='ovrow';colRow.textContent='Colour';const colSel=document.createElement('select');colSel.id='textColour';
 for(const name of STYLE_KEYS){const op=document.createElement('option');op.value=name;op.textContent=name;colSel.appendChild(op);}
 colSel.value=o.style||'main';colSel.onchange=()=>{const before=snapshot();o.style=colSel.value;commit(before);};colRow.appendChild(colSel);root.appendChild(colRow);
 // pinning
 const pinRow=document.createElement('div');pinRow.className='ovrow';pinRow.textContent='Pinned to: '+(o.pin&&objectById(o.pin.target)?(objectById(o.pin.target).label||o.pin.target)+' ('+o.pin.kind+')':'nothing');
 root.appendChild(pinRow);
 const pinBtn=document.createElement('button');pinBtn.type='button';pinBtn.id='textPin';pinBtn.className='wide small';pinBtn.textContent=o.pin?'Unpin':'Pin to the selected object';
 pinBtn.disabled=!o.pin&&selected.size!==1;
 pinBtn.onclick=()=>{if(o.pin){editObject(o,x=>{x.pin=null;});return;}const target=[...selected].find(id=>id!==o.id);const pin=target&&pinTextTo(o,target);
  if(!pin){message('Select the object to pin to as well as this text (shift-click), then pin.',true);return;}editObject(o,x=>{x.pin=pin;});};
 root.appendChild(pinBtn);
 const edit=document.createElement('button');edit.type='button';edit.id='textEdit';edit.className='wide small';edit.textContent='Edit the text inline';edit.onclick=()=>openTextEditor(o,false);root.appendChild(edit);}
function textSubmenu(){const targets=allTextTargets();const one=targets[0];
 return [{header:targets.length>1?targets.length+' text objects':'Text'},
  ...targets.map(o=>({label:'Edit “'+String(o.text||'').slice(0,18)+(String(o.text||'').length>18?'':'')+'”',action:()=>openTextEditor(o,false)})),
  {header:'Size'},...Object.keys(TEXT_SIZES).map(k=>({label:k,action:()=>{const b=snapshot();for(const o of targets)o.fs=k;commit(b);}})),
  {header:'Align'},...TEXT_ALIGN.map(a=>({label:a,action:()=>{const b=snapshot();for(const o of targets)o.align=a;commit(b);}})),
  {header:'Colour'},...STYLE_KEYS.map(k=>({label:k,action:()=>{const b=snapshot();for(const o of targets)o.style=k;commit(b);}})),
  {header:'Pin'},
  {label:'Pin to the other selected object',action:()=>{const b=snapshot();const ids=contextIds();for(const o of targets){const target=ids.find(id=>id!==o.id);const pin=target&&pinTextTo(o,target);if(pin)o.pin=pin;}commit(b);}},
  {label:'Unpin',action:()=>{const b=snapshot();for(const o of targets)o.pin=null;commit(b);}},
  {header:'Content'},{label:'Display formula (no $$)',action:()=>{const b=snapshot();for(const o of targets)o.math=!o.math;commit(b);}}];}
// A one-line prompt, through window.prompt when it is there: returns the new value, or null for cancel/no answer.
function askText(title,value){try{return window.prompt(title,value);}catch(e){return null;}}
function field(parent,label,value,onchange,placeholder=''){const lab=document.createElement('label');lab.textContent=label;const inp=document.createElement('input');inp.className='wide';inp.value=value;inp.placeholder=placeholder;inp.onchange=()=>{try{onchange(inp.value);}catch(e){message(e.message,true);schedule();}};lab.appendChild(inp);parent.appendChild(lab);return inp;}
// Degree suffixes stay exact: 60deg becomes 60*pi/180. Unsuffixed inputs are radians.
function parseAngleExpr(text){const m=/^(.*?)(?:deg|°)\s*$/i.exec(String(text).trim().replaceAll('π','pi'));if(!m)return H.parseExpr(String(text).replaceAll('π','pi'));return H.Op('*',H.parseExpr(m[1]),H.Op('/',H.Sym('pi'),H.Num(180)));}
function angleField(parent,label,expr,replace){const unit=ANGLE_UNITS.includes(state.angleUnit)?state.angleUnit:'radians',suffix=unit==='degrees'?' (degrees)':unit==='pi'?' (multiples of π)':' (radians)';const shown=H.isNumericExpr(expr)?formatAngle(val(expr),state.decimals,unit).text:H.pretty(expr);return field(parent,label+suffix,shown,v=>replace(v?parseAngleExpr(v):expr));}
function exactField(parent,label,expr,replace){return H.isNumericExpr(expr)?field(parent,label,'',v=>replace(v?H.parseExpr(v):H.Num(val(expr))),fmt(val(expr))):field(parent,label,H.pretty(expr),v=>replace(v?H.parseExpr(v):expr));}
// Groups are recursive scene structure. Their geometry still comes from their ordinary members.
function groupDescendants(id,seen=new Set()){if(seen.has(id))return seen;seen.add(id);const o=objectById(id);if(o?.type==='group')for(const parent of o.parents)groupDescendants(parent,seen);return seen;}
function outermostGroupRoots(ids){const roots=new Set();for(const id of ids)for(const o of state.objects)if(o.type==='group'&&groupDescendants(o.id).has(id)&&!groupAncestry(o.id).length)roots.add(o.id);return[...roots];}
function selectionUnits(ids,expandGroups=true){const expanded=new Set();const grow=id=>{for(const child of groupDescendants(id))expanded.add(child);const o=objectById(id);if(o?.groupId){expanded.add(o.groupId);for(const part of state.objects)if(part.groupId===o.groupId)expanded.add(part.id);}else if(o?.type==='gtri')for(const part of state.objects)if(part.groupId===o.id)expanded.add(part.id);};for(const id of ids){const roots=expandGroups?outermostGroupRoots([id]):[];if(roots.length)for(const root of roots)grow(root);else grow(id);}return[...expanded].filter(id=>objectById(id)?.type!=='group');}
function selectionTopUnits(ids){const members=new Set(selectionUnits(ids)),remaining=new Set(members),units=state.objects.filter(o=>o.type==='group').map(o=>({id:o.id,members:[...groupDescendants(o.id)].filter(id=>objectById(id)?.type!=='group')})).filter(g=>g.members.length&&g.members.every(id=>members.has(id))).map(g=>g.id),roots=units.filter(id=>!units.some(other=>other!==id&&groupDescendants(other).has(id)));for(const root of roots)for(const id of groupDescendants(root))remaining.delete(id);return[...roots,...remaining];}
function selectionWithGroupRoots(ids){const out=new Set(ids);for(const o of state.objects)if(o.type==='group'&&[...groupDescendants(o.id)].some(id=>out.has(id)))out.add(o.id);return out;}
function groupName(id){return(objectById(id)||{}).label||id;}
function groupAncestry(id){const out=[];for(const o of state.objects)if(o.type==='group'&&o.id!==id&&groupDescendants(o.id).has(id))out.push({id:o.id,name:groupName(o.id)});return out;}
let nextGroupNumber=1;
function makeSelectionGroup(ids=editTargets().map(o=>o.id)){const units=selectionTopUnits(ids);if(selectionUnits(ids).length<2){message('Select at least two objects to group.');return null;}const before=snapshot(),number=nextGroupNumber++,o=newObject('group',{parents:units,label:`Group ${number}`,style:'main'});selected=new Set(selectionUnits([o.id]));commit(before);message(`${o.label}: ${selectionUnits(ids).length} objects. Ctrl+Shift+G ungroups one level.`);return o;}
function ungroupSelection(ids=editTargets().map(o=>o.id)){const units=selectionTopUnits(ids).filter(id=>objectById(id)?.type==='group');if(!units.length){message('No selected group to ungroup.');return false;}const before=snapshot();for(const id of units){const o=objectById(id);if(o)state.objects.splice(state.objects.indexOf(o),1);}commit(before);message(`Ungrouped ${units.length} group${units.length===1?'':'s'}; nested groups kept.`);return true;}
function deleteSelection(ids=editTargets().map(o=>o.id)){const before=snapshot();for(const id of selectionWithGroupRoots(ids))if(objectById(id))deleteObject(id);commit(before);}
function materializedParent(o){const r=resolve(o.id),out={...JSON.parse(JSON.stringify(o)),parents:[],mode:undefined};delete out.mode;if(o.type==='point'){out.x=numberExpr(r.point.x);out.y=numberExpr(r.point.y);out.staticPoint=r.point;}else if(o.type==='geodesic')out.staticGeo=r.geo;else out.freeGeometry=true,out.staticResult=JSON.parse(JSON.stringify(r));if(out.freeGeometry){out.type='freeGeometry';delete out.x;delete out.y;}return out;}
function clipboardPacket(ids){const included=new Set(selectionUnits(ids));for(const root of selectionTopUnits(ids))if(objectById(root)?.type==='group')for(const id of groupDescendants(root))if(objectById(id)?.type==='group')included.add(id);const selectedObjects=state.objects.filter(o=>included.has(o.id)),external=new Map();for(const o of selectedObjects){const refs=[...o.parents,...(o.components||[]),...(o.groupId?[o.groupId]:[]),...(o.isometryId?[o.isometryId]:[]),...(o.clipId?[o.clipId]:[]),...(o.pin?.target?[o.pin.target]:[])];for(const parent of refs)if(objectById(parent)&&!included.has(parent))external.set(parent,materializedParent(objectById(parent)));}
 return{format:'HyperFigClipboard',version:1,selected:selectedObjects.map(o=>o.id),objects:[...external.values(),...selectedObjects.map(o=>JSON.parse(JSON.stringify(o)))],parameters:JSON.parse(JSON.stringify(state.parameters||[]))};}
const CLIPBOARD_KEY='hyperfig.clipboard.v1';
function writeClipboard(ids,cut=false){const packet=clipboardPacket(ids);if(!packet.objects.length){message('Select objects to copy.');return null;}try{localStorage.setItem(CLIPBOARD_KEY,JSON.stringify(packet));}catch(e){message('The copied scene could not be stored in this browser.');return null;}if(cut){deleteSelection(ids);message(`Cut ${packet.objects.length} objects. Paste puts them on top of the original position.`);}else passiveMessage(`Copied ${packet.objects.length} objects.`);return packet;}
function pasteClipboard(packet){if(!packet||packet.format!=='HyperFigClipboard'||!Array.isArray(packet.objects))throw Error('No copied HyperFig objects to paste');const before=snapshot(),map=new Map(),made=[];for(const param of packet.parameters||[])if(!parameterByName(param.name))state.parameters.push(JSON.parse(JSON.stringify(param)));
 const pasted=JSON.parse(JSON.stringify(packet.objects));for(const source of pasted){const replacement='o'+state.nextId++,o=newObject(source.type,{...source,id:replacement});map.set(source.id,replacement);made.push(o);}
 for(const o of made){o.parents=(o.parents||[]).map(id=>map.get(id));if(o.components)o.components=o.components.map(id=>map.get(id));if(o.groupId)o.groupId=map.get(o.groupId);if(o.isometryId)o.isometryId=map.get(o.isometryId);if(o.pin?.target)o.pin.target=map.get(o.pin.target);if(o.clipId)o.clipId=map.get(o.clipId);}
 selected=new Set(selectionUnits(pasted.filter(o=>(packet.selected||packet.objects.map(x=>x.id)).includes(o.id)).map(o=>map.get(o.id))));const beforeObjects=new Set(before?JSON.parse(before).objects.map(o=>o.id):[]);const overlapping=packet.objects.some(o=>beforeObjects.has(o.id));commit(before);return{made,overlapping};}
function readClipboard(){try{return JSON.parse(localStorage.getItem(CLIPBOARD_KEY)||'null');}catch(e){return null;}}
function duplicateSelection(ids=editTargets().map(o=>o.id)){const packet=clipboardPacket(ids);if(!packet.objects.length){message('Select objects to duplicate.');return false;}const result=pasteClipboard(packet);message(`Duplicate placed on top of the original${result.overlapping?'; drag the selected copy away.':'.'}`);return result;}
function pasteStoredClipboard(){try{const packet=readClipboard();if(!packet){message('Nothing copied to paste.');return false;}const result=pasteClipboard(packet);message(`${result.overlapping?'Pasted on top of the original; drag the selected copy away.':'Pasted the copied objects on top of their original position.'}`);return result;}catch(e){message(e.message,true);return false;}}
function editTargets(){const list=selectionUnits([...selected]).map(id=>objectById(id)).filter(Boolean);return list;}

const RECENT_COLOURS_KEY='hyperfig.recentColours';
function recentColours(){try{const values=JSON.parse(localStorage.getItem(RECENT_COLOURS_KEY)||'[]');return Array.isArray(values)?values.filter(v=>{try{parseColourInput(v);return true;}catch(e){return false;}}).slice(0,8):[];}catch(e){return[];}}
function rememberColour(value){const raw=String(value||''),slot=/^palette:(\d+)$/.exec(raw),concrete=slot?preset().palette[Number(slot[1])]:raw;if(concrete===undefined||concrete===null||concrete==='')return;let parsed;try{parsed=parseColourInput(concrete);}catch(e){return;}const next=[parsed.value,...recentColours().filter(x=>x!==parsed.value)].slice(0,8);try{localStorage.setItem(RECENT_COLOURS_KEY,JSON.stringify(next));}catch(e){}}
function renderRecentColours(host,apply){if(!host)return;host.replaceChildren();const values=recentColours();host.hidden=!values.length;for(const value of values){const b=document.createElement('button');b.type='button';b.className='sw';b.style.background=resolveColourHex(value);b.title=value;b.setAttribute('aria-label','Recent colour '+value);b.dataset.colour=value;b.onclick=()=>apply(value);host.appendChild(b);}}
function applyObjectColour(ids,value){const parsed=parseColourInput(value);setOverride(ids,'color',parsed.value);}

// Sets (value !== undefined) or clears (value === undefined) one override property on every target, as one undo step.
function setOverride(ids,key,value){const targets=ids.map(id=>objectById(id)).filter(Boolean);if(!targets.length)return;if(value!==undefined&&value!==null&&['color','fillColor','secondFill'].includes(key))rememberColour(value);const before=snapshot();
 for(const o of targets){const ov={...(o.override||{})};if(value===undefined||value===null)delete ov[key];else ov[key]=value;if(Object.keys(ov).length)o.override=ov;else delete o.override;}
 commit(before);}
function setOverrideValues(ids,values){const targets=ids.map(id=>objectById(id)).filter(Boolean);if(!targets.length)return;for(const[key,value]of Object.entries(values))if(value!==undefined&&value!==null&&['color','fillColor','secondFill'].includes(key))rememberColour(value);const before=snapshot();
 for(const o of targets){const ov={...(o.override||{})};for(const[key,value]of Object.entries(values)){if(value===undefined||value===null)delete ov[key];else ov[key]=value;}if(Object.keys(ov).length)o.override=ov;else delete o.override;}
 commit(before);}
function setStyleName(ids,name){const targets=ids.map(id=>objectById(id)).filter(Boolean);if(!targets.length)return;const before=snapshot();for(const o of targets)o.style=name;commit(before);}
function resetAllOverrides(ids){const targets=ids.map(id=>objectById(id)).filter(Boolean);if(!targets.length)return;const before=snapshot();for(const o of targets)delete o.override;commit(before);}
// Value an object ends up with: its override, else its style, else the main style.
function effectivePaint(o){const p=preset(),base=styleFor(p,'main')||{},style=styleFor(p,o.style||'main')||{},ov=o.override||{};const eff=k=>ov[k]!==undefined&&ov[k]!==null?ov[k]:style[k]!==undefined?style[k]:base[k];
 const colour=svgPaintFor(p,o.style||'main',ov);return{...colour,color:eff('color'),width:Number(eff('width')||0),dash:eff('dash')||'',fill:eff('fill')||'none',fillOpacity:Number(eff('fillOpacity')),pointSize:Number(eff('pointSize')||3),pointShape:eff('pointShape')||'disk',labelSize:Number(eff('labelSize')||13),labelVisible:eff('labelVisible')!==false,fromStyle:k=>(o.override||{})[k]===undefined};}
// Tiling fills are independent of their strokes. A legacy/default main style has fill:none, which means
// the old line-colour fill at 0.16 for tilings only; an explicit override fill:none really is empty.
function tilingFirstFill(o,theme=state.theme,lineStyle=o.style||'main'){const p=preset(),style=styleFor(p,o.style||'main')||{},line=styleFor(p,lineStyle)||style,ov=o.override||{},mode=ov.fill!==undefined?ov.fill:style.fill&&style.fill!=='none'?style.fill:'line';if(mode==='none')return null;
 const fromStyle=ov.fill===undefined&&style.fill&&style.fill!=='none',raw=ov.fillColor!==undefined?ov.fillColor:mode==='palette'?ov.color??style.color:fromStyle?style.color:ov.color??(mode==='line'?line.color:style.color);
 const opacity=Number(ov.fillOpacity!==undefined?ov.fillOpacity:fromStyle?style.fillOpacity:.16),colour=objectPaint({style:'main',override:{color:raw}},theme);return{color:colour.stroke,opacity:Number.isFinite(opacity)?Math.min(1,Math.max(0,opacity)):.16};}
function tilingSecondFill(o,theme=state.theme){const ov=o.override||{},raw=ov.secondFill;if(raw===undefined||raw===null||raw==='none')return null;const opacity=Number(ov.secondFillOpacity??.16),colour=objectPaint({style:'main',override:{color:raw}},theme);return{color:colour.stroke,opacity:Number.isFinite(opacity)?Math.min(1,Math.max(0,opacity)):.16};}
// One labelled row with a value control and a per-property "Reset to style" button.
function overrideRow(root,o,key,label,control,hasValue){const row=document.createElement('div');row.className='ovrow';row.dataset.override=key;const lab=document.createElement('label');lab.textContent=label;lab.htmlFor=control.id||'';const reset=document.createElement('button');reset.type='button';reset.className='iconbtn reset-hint';reset.dataset.resetOverride=key;reset.textContent='↺';reset.title='Reset to style';reset.setAttribute('aria-label',`Reset ${label} to style`);reset.disabled=!o.override||o.override[key]===undefined;reset.onclick=()=>setOverride(editTargets().map(x=>x.id),key,undefined);row.append(lab,control,reset);root.appendChild(row);return row;}
// Colour, width, dash, fill, points, label and style controls for the current target set, as override rows.
function overrideControls(host,o,targets){host.replaceChildren();const ids=targets.map(x=>x.id),eff=effectivePaint(o),p=preset();

 const colour=document.createElement('input');colour.type='color';colour.id='ovColor';colour.value=resolveColourHex(eff.color,p);colour.setAttribute('aria-label','Colour picker');
 const colourText=document.createElement('input');colourText.id='ovColorText';colourText.value=String(eff.color);colourText.placeholder='#1f77b4 or red!70!black';colourText.setAttribute('aria-label','Hex or xcolor expression');
 const colourLine=document.createElement('span');colourLine.className='colour-line';colourLine.append(colour,colourText);
 const palette=document.createElement('div');palette.className='ovpalette';p.palette.forEach((c,i)=>{const b=document.createElement('button');b.type='button';b.className='sw'+(String(eff.color)===`palette:${i}`?' active':'');b.style.background=resolveColourHex(c,p);b.dataset.palette=String(i);b.title=String(c);b.setAttribute('aria-label',`Palette colour ${i+1}: ${c}`);b.onclick=()=>setOverride(ids,'color',`palette:${i}`);palette.appendChild(b);});
 const recent=document.createElement('div');recent.id='ovRecentColours';recent.className='ovpalette recent-colours';recent.title='Recently used colours';
 colour.onchange=()=>applyObjectColour(ids,colour.value);colourText.onchange=()=>{try{applyObjectColour(ids,colourText.value);}catch(e){message(e.message,true);colourText.value=String(effectivePaint(o).color);}};renderRecentColours(recent,value=>applyObjectColour(ids,value));
 const colourWrap=document.createElement('span');colourWrap.className='ovcolour';colourWrap.append(colourLine,palette,recent);
 overrideRow(host,o,'color','Colour',colourWrap,true);
 const width=document.createElement('select');width.id='ovDash';width.innerHTML=[['','solid'],['5 3','dashed'],['1.2 2','dotted'],['5 2 1.2 2','dash-dotted']].map(([v,t])=>`<option value="${v}">${t}</option>`).join('');width.value=eff.dash&&[...width.options].some(x=>x.value===eff.dash)?eff.dash:'';width.onchange=()=>setOverride(ids,'dash',width.value||'');overrideRow(host,o,'dash','Dash',width,true);
 const wnum=document.createElement('input');wnum.type='number';wnum.min='0.2';wnum.step='0.1';wnum.id='ovWidth';wnum.value=Number(eff.width).toFixed(1);wnum.onchange=()=>setOverride(ids,'width',Math.max(.2,Number(wnum.value)||.6));overrideRow(host,o,'width','Width (pt)',wnum,true);
 const allowFill=targets.every(o=>['polygon','tessellation','triangleTiling'].includes(o.type));if(allowFill){const tiling=targets.every(x=>x.type==='triangleTiling'),first=tiling?tilingFirstFill(o):null,ov=o.override||{};
 const fill=document.createElement('select');fill.id='ovFill';fill.innerHTML=tiling?`<option value="line">line colour</option><option value="none">none</option><option value="light">custom colour</option>`:`<option value="none">none</option><option value="light">light</option><option value="custom">custom opacity</option>`;
 fill.value=tiling?(ov.fill??(eff.fill==='none'?'line':'light')):['none','light'].includes(eff.fill)?eff.fill:eff.fill==='none'?'none':'custom';
 fill.onchange=()=>{if(tiling)setOverride(ids,'fill',fill.value);else if(fill.value==='none')setOverride(ids,'fill','none');else if(fill.value==='light'){setOverride(ids,'fill','light');setOverride(ids,'fillOpacity',.12);}else{setOverride(ids,'fill','light');}};
 const fillWrap=document.createElement('span');fillWrap.className='ovcolour';fillWrap.appendChild(fill);
 if(tiling){const colour=document.createElement('input');colour.type='color';colour.id='ovFillColor';colour.value=first?first.color:'#000000';colour.setAttribute('aria-label','Fill colour');colour.onchange=()=>setOverrideValues(ids,{fill:'light',fillColor:colour.value});fillWrap.appendChild(colour);}
 const fillRow=overrideRow(host,o,'fill','Fill',fillWrap,true);if(tiling)fillRow.querySelector('[data-reset-override]').onclick=()=>setOverrideValues(ids,{fill:undefined,fillColor:undefined});
 const fop=document.createElement('input');fop.type='number';fop.min='0';fop.max='1';fop.step='0.02';fop.id='ovFillOpacity';fop.value=tiling?(first?first.opacity.toFixed(2):Number(ov.fillOpacity??.16).toFixed(2)):Number.isFinite(eff.fillOpacity)?eff.fillOpacity.toFixed(2):'.12';fop.onchange=()=>setOverride(ids,'fillOpacity',Math.min(1,Math.max(0,Number(fop.value)||0)));overrideRow(host,o,'fillOpacity','Fill opacity',fop,true);
 if(tiling){const second=tilingSecondFill(o),secondSel=document.createElement('select');secondSel.id='ovSecondFill';secondSel.innerHTML='<option value="none">none</option><option value="light">custom colour</option>';secondSel.value=second?'light':'none';secondSel.onchange=()=>setOverride(ids,'secondFill',secondSel.value==='none'?'none':(second||first||{color:eff.color}).color);
  const wrap=document.createElement('span');wrap.className='ovcolour';wrap.appendChild(secondSel);const colour=document.createElement('input');colour.type='color';colour.id='ovSecondFillColor';colour.value=resolveColourHex((second||first||{color:'#000000'}).color,p);colour.setAttribute('aria-label','Second fill colour');colour.onchange=()=>setOverride(ids,'secondFill',colour.value);wrap.appendChild(colour);overrideRow(host,o,'secondFill','Second fill',wrap,true);
  const op=document.createElement('input');op.type='number';op.min='0';op.max='1';op.step='0.02';op.id='ovSecondFillOpacity';op.value=Number(ov.secondFillOpacity??.16).toFixed(2);op.onchange=()=>setOverride(ids,'secondFillOpacity',Math.min(1,Math.max(0,Number(op.value)||0)));overrideRow(host,o,'secondFillOpacity','Second fill opacity',op,true);}
 }const size=document.createElement('input');size.type='number';size.min='1';size.step='0.5';size.id='ovPointSize';size.value=eff.pointSize;size.onchange=()=>setOverride(ids,'pointSize',Math.max(1,Number(size.value)||3));overrideRow(host,o,'pointSize','Point size',size,true);
 const shape=document.createElement('select');shape.id='ovPointShape';shape.innerHTML=POINT_SHAPES.map(n=>`<option value="${n}">${n}</option>`).join('');shape.value=eff.pointShape;shape.onchange=()=>setOverride(ids,'pointShape',shape.value);overrideRow(host,o,'pointShape','Point shape',shape,true);
 const lsize=document.createElement('input');lsize.type='number';lsize.min='6';lsize.step='1';lsize.id='ovLabelSize';lsize.value=eff.labelSize;lsize.onchange=()=>setOverride(ids,'labelSize',Math.max(6,Number(lsize.value)||13));overrideRow(host,o,'labelSize','Label size',lsize,true);
 const curveTypes=['geodesic','segment','ray','arc','circle','hypercycle','horocycle','polygon','commonPerp'],curves=targets.every(o=>curveTypes.includes(o.type)||o.type==='image'&&curveTypes.includes(o.sourceType));if(curves){const arrows=document.createElement('select');arrows.id='ovArrows';for(const value of ARROW_MODES){const op=document.createElement('option');op.value=value;op.textContent=value==='middle2'?'middle ×2':value;arrows.appendChild(op);}arrows.value=eff.arrows;arrows.onchange=()=>setOverride(ids,'arrows',arrows.value);overrideRow(host,o,'arrows','Arrows',arrows,true);}
 const tickTargets=targets.every(o=>['segment','arc','polygon'].includes(o.type)||o.type==='image'&&['segment','arc','polygon'].includes(o.sourceType));if(tickTargets){const ticks=document.createElement('select');ticks.id='ovTicks';for(const value of TICK_COUNTS){const op=document.createElement('option');op.value=String(value);op.textContent=value?String(value):'none';ticks.appendChild(op);}ticks.value=String(eff.ticks);ticks.onchange=()=>setOverride(ids,'ticks',Number(ticks.value));overrideRow(host,o,'ticks','Ticks',ticks,true);}
 if(targets.every(o=>o.type==='measure'&&measureData(o).kind==='angle')){const marks=document.createElement('select');marks.id='ovAngleMarks';for(const value of ANGLE_MARK_MODES){const op=document.createElement('option');op.value=value;op.textContent=value.startsWith('arc')?value.slice(3)+' arc'+(value==='arc1'?'':'s'):value.slice(4)+' tick'+(value==='tick1'?'':'s');marks.appendChild(op);}marks.value=eff.marks;marks.onchange=()=>setOverride(ids,'marks',marks.value);overrideRow(host,o,'marks','Marks',marks,true);}
 const lchk=document.createElement('input');lchk.type='checkbox';lchk.id='ovLabelVisible';lchk.checked=eff.labelVisible;lchk.onchange=()=>setOverride(ids,'labelVisible',lchk.checked);overrideRow(host,o,'labelVisible','Show label',lchk,true);}
function domainNumberText(o,r){return(o.sideNumbers||r?.sideNumbers||[]).join(', ');}
function domainNumberList(text,n){const values=String(text).split(/[\s,]+/).filter(Boolean).map(Number);if(values.length!==n||values.some(v=>!Number.isInteger(v)||v<1))throw Error(`Enter ${n} positive side numbers separated by commas.`);return values;}
function fundamentalSelectionInspector(root,o){
 const r=resolve(o.id),report=document.createElement('div');report.className='small';report.id='selectionDomainValidity';report.textContent=(r&&r.validation?.text)||'Choose a domain and generators.';root.appendChild(report);
 const edit=document.createElement('button');edit.type='button';edit.className='wide small';edit.id='openGroupPanel';edit.textContent='Edit in the Group tab';edit.onclick=()=>{showTab('group');renderGroupPanel();};root.appendChild(edit);
}
function groupDomainInspector(root,o,wordValue='a b A B'){
 const r=resolve(o.id),report=document.createElement('div');report.className='small';report.id='domainValidity';report.textContent=(r&&r.validation?.text)||'Choose a domain and generators.';root.appendChild(report);
 const select=(id,text,value,options,change)=>{const lab=document.createElement('label');lab.className='ovrow';lab.textContent=text;const control=document.createElement('select');control.id=id;for(const[v,name]of options){const op=document.createElement('option');op.value=String(v);op.textContent=name;control.appendChild(op);}control.value=String(value);control.onchange=()=>{const before=snapshot();change(control.value);commit(before);renderGroupPanel();};lab.appendChild(control);root.appendChild(lab);return control;};
 select('domainPanelLabels','Side labels',o.sideLabels||'numbers',[['numbers','Numbers'],['letters','Letters with inverses'],['arrows','Paired arrows'],['none','None']],v=>Object.assign(o,{sideLabels:v}));
 const arrow=select('domainPanelArrow','Arrow family',o.arrowClass||1,[[1,'Single'],[2,'Double'],[3,'Triple']],v=>Object.assign(o,{arrowClass:Number(v)}));arrow.closest('label').hidden=o.kind==='reflection'||o.sideLabels!=='arrows';
 field(root,o.kind==='reflection'?'Layers':'Layers (vertex coronas)',objectNumber(o.layers)||1,v=>{const b=snapshot();o.layers=Math.max(1,Math.min(8,parseInt(v)||1));commit(b);});
 select('domainPanelOrientation','Side-map orientation',o.orientation||'reverse',[['reverse','orientation-reversing'],['direct','orientation-preserving']],v=>Object.assign(o,{orientation:v}));
 for(const key of['p','q','r']){if(!['pq','pqr'].includes(o.preset)||key==='r'&&o.preset!=='pqr')continue;const input=field(root,key,o[key]??(key==='r'?7:key==='p'?7:3),v=>{const b=snapshot();o[key]=Number(v)||(key==='p'?7:3);commit(b);});input.id='domainPanel'+key.toUpperCase();}
 if(o.kind!=='reflection'){const lab=document.createElement('label');lab.className='ovrow';lab.textContent='Side numbering';const edit=document.createElement('input');edit.id='domainPanelNumbers';edit.value=domainNumberText(o,r);edit.onchange=()=>{try{const values=domainNumberList(edit.value,r.domain.length),before=snapshot();o.sideNumbers=values;commit(before);}catch(e){message(e.message,true);edit.value=domainNumberText(o,r);}};lab.appendChild(edit);root.appendChild(lab);}
 if(o.preset==='triangleSurface'){
  const actions=triangleActionsFor(o),label=document.createElement('label');label.className='ovrow';label.textContent='Triangle-group presentation';const select=document.createElement('select');select.id='triangleActionPicker';for(const action of actions){const option=document.createElement('option');option.value=action.label;option.textContent=`${action.label} · (${action.signature.join(',')}`;option.textContent+=')';select.appendChild(option);}select.value=o.triangleActionPicker||o.triangleActionId||o.triangleId;select.onchange=()=>{o.triangleActionPicker=select.value;};label.appendChild(select);root.appendChild(label);const details=document.createElement('details');details.id='trianglePresentationDetails';details.className='surface-alias-details';const summary=document.createElement('summary');summary.textContent='Aliases and other presentations';details.appendChild(summary);for(const action of actions){const line=document.createElement('div');line.className='small';line.textContent=`${action.label} · (${action.signature.join(',')}) · ${triangleAliases(action).join(', ')}${action.name?' · '+action.name:''}`;details.appendChild(line);}root.appendChild(details);
  const button=document.createElement('button');button.type='button';button.id='drawTriangleSurfaceTiling';button.className='wide small';button.textContent='Draw this triangle tiling';button.onclick=()=>createTriangleActionTiling(o.id,select.value);root.appendChild(button);
 }
 const heading=document.createElement('h3');heading.textContent='Systoles';root.appendChild(heading);
 for(const[all,text]of[[false,'Show one systole'],[true,'Show all systoles']]){const button=document.createElement('button');button.type='button';button.id=all?'showAllSystoles':'showOneSystole';button.className='wide small';button.textContent=text;button.disabled=!systoleActionId(o);button.onclick=()=>createSystoles(o.id,all);root.appendChild(button);}
 const title=document.createElement('div');title.className='small';title.textContent='Axis of a word (a, b, A = a⁻¹; side numbers with ⁻¹)';root.appendChild(title);const word=document.createElement('input');word.id='groupWordInput';word.value=wordValue;word.spellcheck=false;root.appendChild(word);const axis=document.createElement('button');axis.type='button';axis.id='groupWordAxis';axis.className='wide small';axis.textContent='Draw axis of word';axis.onclick=()=>createAxisObject(o.id,word.value);root.appendChild(axis);
}
function matrixAxisLiftResult(o,source){
 // If the axis is a train of domain sides/vertices, there need not be an unambiguous
 // side-following walk. Show one exact finite lift of its known period instead of
 // hiding that quotient geodesic. The trace supplies the period independently.
 const foot=H.pointToGeodesic(H.C(),source.geo).foot,other=ISO.apply(source.transform,foot),length=H.dist(foot,other),fixed=source.geo.endpoints.map(z=>ISO.apply(source.transform,z)),a=source.geo.endpoints;
 const axisError=Math.min(H.abs(H.sub(fixed[0],a[0]))+H.abs(H.sub(fixed[1],a[1])),H.abs(H.sub(fixed[0],a[1]))+H.abs(H.sub(fixed[1],a[0])));
 if(!(axisError<2e-6)||Math.abs(length-source.length)>2e-6)return{kind:'wrapped',ok:false,error:'The matrix does not preserve this axis with its stated translation length.'};
 const geo=H.geodesicFromPoints(foot,other),piece={a:foot,b:other,geo,length,points:H.geodesicSegmentSamples(geo,foot,other,48)};
 return wrappedSuccess(o,[piece],[],source.transform,{traceLength:source.length,pieceLength:length});
}
function systoleActionId(o){
 if(o?.preset==='triangleSurface'){const id=o.triangleId||'T2.1';return['T2.1','T3.1','T3.3','T4.2','T7.1'].includes(id)?id:null;}
 return{bolza:'T2.1',klein:'T3.1',picard:'T3.3',bring:'T4.2'}[o?.preset]||null;
}

function createSystoles(domainId,all=false){
 const start=performance.now(),domain=objectById(domainId),id=systoleActionId(domain);if(!domain||!id){message('Systoles need a known triangle-group surface.',true);return[];}
 message(all?'Computing all systoles from the Dirichlet side pairings…':'Computing a systole from the Dirichlet side pairings…');
 try{
  const result=GroupAction.quotedSystoles(id,'triangleSurface',domain.triangleCentre||'r'),accepted=[];
  for(const candidate of result.systoles){
   for(const equivalent of candidate.equivalents||[candidate]){
    const props={type:'wrappedGeodesic',parents:[domainId,domainId],mode:'matrixAxis',matrix:GroupAction.matrixAxisCopy(equivalent.transform),cap:200,axisFallback:true,showLength:false,style:'accent'};let r=wrappedGeodesicResult(props);
    if(!r.ok)r=matrixAxisLiftResult(props,GroupAction.axisFromMatrix(decodeIsometryTransform(props.matrix)));
    if(r.ok){accepted.push({props,result:r});break;}
   }
  }
  if(!accepted.length)throw Error('No systole could be wrapped through this domain.');
  const before=snapshot(),made=(all?accepted:accepted.slice(0,1)).map(({props})=>newObject('wrappedGeodesic',props));selected=new Set(made.map(o=>o.id));commit(before);
  const ms=performance.now()-start;message(`${made.length} systole${made.length===1?'':'s'} created in ${ms.toFixed(0)} ms. No lengths are displayed unless you label them.`);
  return made.map(o=>({id:o.id,count:made.length,candidates:result.systoles.length,accepted:accepted.length,ms,result:resolve(o.id)}));
 }catch(e){message(e.message,true);return[];}
}
let groupPanelDomainId=null,groupPanelKey='',groupPanelState=null,groupPanelPreferPicker=false;
function renderGroupPanel(){
 const root=$('groupPanel');if(!root)return;if(groupPanelState!==state){groupPanelState=state;groupPanelKey='';}const oldWord=$('groupWordInput')?.value||'a b A B',domains=state.objects.filter(o=>o.type==='fundamental'),targets=editTargets(),key=JSON.stringify([activeTab,domains.map(o=>[o.id,o.preset,o.kind,o.sideLabels]),targets.map(o=>[o.id,o.type,o.clipId,o.rotation,o.rotationCentre]),groupPanelDomainId]);if(key===groupPanelKey&&root.childElementCount>1)return;groupPanelKey=key;root.replaceChildren();
 const lab=document.createElement('label');lab.className='ovrow';lab.textContent='Working domain';const picker=document.createElement('select');picker.id='groupDomainPicker';picker.appendChild(new Option('Choose a domain',''));
 for(const o of domains)picker.appendChild(new Option(domainClipOptionName(o),o.id));
 let id=groupPanelPreferPicker&&objectById(groupPanelDomainId)?.type==='fundamental'?groupPanelDomainId:targets.find(o=>o.type==='fundamental')?.id||objectById(targets[0]?.clipId)?.type==='fundamental'&&targets[0].clipId;groupPanelPreferPicker=false;
 if(!id&&groupPanelDomainId&&objectById(groupPanelDomainId)?.type==='fundamental')id=groupPanelDomainId;groupPanelDomainId=id||null;picker.value=id||'';picker.onchange=()=>{groupPanelDomainId=picker.value||null;groupPanelPreferPicker=true;groupPanelKey='';renderGroupPanel();};lab.appendChild(picker);root.appendChild(lab);
 const domain=id&&objectById(id);if(domain){const workspace=document.createElement('div');workspace.id='groupDomainWorkspace';root.appendChild(workspace);groupDomainInspector(workspace,domain,oldWord);}
 for(const o of targets.filter(o=>o.type==='wrappedGeodesic')){const title=document.createElement('h3');title.textContent='Wrapped geodesic';root.appendChild(title);
  const lr=document.createElement('label');lr.className='ovrow';lr.textContent='Show length';const lc=document.createElement('input');lc.type='checkbox';lc.id='wrappedShowLength';lc.checked=o.showLength!==false;lc.onchange=()=>{const b=snapshot();o.showLength=lc.checked;commit(b);};lr.appendChild(lc);root.appendChild(lr);
  const rr=document.createElement('label');rr.className='ovrow';rr.textContent='Show lifts in domain layers';const rc=document.createElement('input');rc.type='checkbox';rc.id='wrappedShowLifts';rc.checked=!!o.lifts;rc.onchange=()=>{const b=snapshot();o.lifts=rc.checked;o.liftLayers=Math.max(2,objectById(o.parents[1])?.layers||2);commit(b);};rr.appendChild(rc);root.appendChild(rr);
 }
 for(const o of targets.filter(o=>o.type==='tessellation'||o.type==='triangleTiling')){
  const title=document.createElement('h3');title.textContent='Tiling';root.appendChild(title);const keys=o.type==='tessellation'?(o.layers!==undefined?['p','q','layers']:['p','q','depth']):['p','q','r','layers'];
  for(const key of keys)field(root,o.type==='triangleTiling'&&o.triangleActionId&&key==='layers'?'Layers (nonempty kernel)':key,o[key],v=>{const b=snapshot(),isTiling=o.type==='triangleTiling',floor=key==='depth'?0:key==='layers'?1:isTiling?2:3;o[key]=Math.max(floor,parseInt(v)||floor);commit(b);});
 }
 if(targets.length){const clipTargets=targets.filter(o=>o.type!=='fundamental'&&o.type!=='isometry');if(clipTargets.length)appendClipDomainControl(root,clipTargets);appendGroupObjectControls(root,targets);}
 const instructions=document.createElement('p');instructions.className='small';instructions.textContent='Select a curve to wrap it or an object to make an orbit. New systoles are ordinary editable curves with no automatic length labels.';root.appendChild(instructions);
}
function domainClipOptionName(o){const names={g2:'4g-gon, g = 2',g3:'4g-gon, g = 3',g4:'4g-gon, g = 4',g5:'4g-gon, g = 5',g6:'4g-gon, g = 6',bolza:'Bolza octagon',klein:'Klein quartic 14-gon',picard:'Picard curve 24-gon',bring:'Bring curve 20-gon',pq:'Reflection {P,Q}',pqr:'Reflection (p,q,r)',custom:'Custom domain'},triangle=o.preset==='triangleSurface'?triangleChoice(HyperTriangle.recordOf(o.triangleId||'T2.1')):null,regular=o.preset==='regularPolygon'?regularPolygonNoteText(o):null,wiman=['wiman1','wiman2'].includes(o.preset)?`Wiman type ${o.preset==='wiman1'?'I':'II'}, g = ${domainGenusValue(o)}`:null;return o.label||(o.type==='fundamental'?(triangle||regular||wiman||names[o.preset]||'Legacy fundamental domain')+' ('+o.id+')':'Polygon ('+o.id+')');}

function appendClipDomainControl(root,targets){if(targets.every(o=>o.type==='triangleTiling'&&o.triangleActionId))return;const first=targets[0],value=first&&first.clipId||'',lab=document.createElement('label');lab.className='ovrow';lab.textContent='Show only inside';const select=document.createElement('select');select.id='clipToDomain';select.appendChild(new Option('Whole scene',''));for(const o of state.objects.filter(x=>(x.type==='polygon'||x.type==='fundamental')&&!targets.includes(x))){select.appendChild(new Option(domainClipOptionName(o),o.id));}select.value=value;select.onchange=()=>{const before=snapshot();for(const o of targets)if(select.value){const fresh=!o.clipId,changed=o.clipId!==select.value;o.clipId=select.value;if(fresh)o.fillDomain=true;if(changed&&o.type==='tessellation'){delete o.rotation;delete o.rotationCentre;}}else{delete o.clipId;delete o.fillDomain;}commit(before);};lab.appendChild(select);root.appendChild(lab);
 if(targets.length===1&&first.type==='tessellation'){const row=document.createElement('label');row.className='ovrow';row.textContent='Fill domain';const check=document.createElement('input');check.type='checkbox';check.id='fillDomain';check.dataset.fillDomain='1';check.checked=!!first.clipId&&(first.fillDomain??true);check.disabled=!first.clipId;check.onchange=()=>{const before=snapshot();first.fillDomain=check.checked;commit(before);};row.appendChild(check);root.appendChild(row);
  if(objectById(first.clipId)?.type==='fundamental'){const status=tilingGroupCheck(first);if(status.applicable&&!status.valid){const warning=document.createElement('div');warning.className='small';warning.id='tilingGroupWarning';warning.dataset.error='true';warning.textContent=`the tiling is not invariant under side pairing ${status.pair}: tiles will not match across glued sides`;root.appendChild(warning);const align=document.createElement('button');align.type='button';align.id='alignTilingGroup';align.className='wide small';align.textContent='Align tiling to the group';align.onclick=()=>{const before=snapshot(),found=findTilingGroupAlignment(first);if(!found){message('No rotation by a multiple of π/n makes this tiling invariant.',true);return;}first.rotation=found.angle;first.rotationCentre=found.centre;commit(before);message('Aligned tiling to the group.');};root.appendChild(align);}}
 }
}
function surfaceDomains(){return state.objects.filter(o=>o.type==='fundamental'&&resolve(o.id)?.kind==='domain'&&resolve(o.id).pairs.length);}
function createWrappedObject(sourceId,domainId,props={}){
 const data={type:'wrappedGeodesic',parents:[sourceId,domainId],mode:'wrap',cap:50,...props},r=wrappedGeodesicResult(data);if(!r.ok){message(r.error,true);return null;}
 const source=objectById(sourceId),before=snapshot(),o=newObject('wrappedGeodesic',{...data,style:source?.style||'accent',override:source?.override?{...source.override}:undefined});selected=new Set([o.id]);commit(before);message(`Closed geodesic: ${r.pieces.length} piece${r.pieces.length===1?'':'s'}, length ${fmt(r.length)}.`);return o;
}
function createAxisObject(domainId,word,props={}){
 const data={type:'wrappedGeodesic',parents:[domainId,domainId],mode:'axis',word,cap:50,...props};let r=wrappedGeodesicResult(data);if(!r.ok&&/domain vertex/.test(r.error)){r=wrappedGeodesicResult({...data,axisFallback:true});if(r.ok)message('The axis crosses domain vertices; it is drawn from the word because wrapping through a vertex is undefined.');}if(!r.ok){message(r.error,true);return null;}
 const before=snapshot(),o=newObject('wrappedGeodesic',{...data,axisFallback:r.axisFallback,style:'accent'});selected=new Set([o.id]);commit(before);message(`Axis word ${r.label}: ${r.pieces.length} piece${r.pieces.length===1?'':'s'}, length ${fmt(r.length)}.`);return o;
}
function continueThroughPairings(id,domainId){return createWrappedObject(id,domainId,{mode:'wrap',cap:50});}
function groupOrbitRecords(domain,depth,mode){
 const pairs=domain.pairs.map(pair=>({...pair,map:groupWordMap(pair,domain.domain)})),by=HyperDomain.augmentPairs(domain.domain,pairs),layers=mode==='corona'&&(['bolza'].includes(domain.preset)||/^g[2-6]$/.test(domain.preset||''))?HyperDomain.normalSurfaceLayers(domain.domain,pairs,depth):HyperDomain.genericLayers(domain.domain,[...by.values()],depth);
 return layers.flatMap((level,levelIndex)=>level.map(rec=>({...rec,level:levelIndex,signed:rec.word.map(g=>typeof g==='number'?g:g.source<g.target?g.index:-g.index)})));
}
function createOrbit(sourceId,domainId,{depth=2,mode='corona',clipMode='domain'}={}){
 const domain=resolve(domainId),source=objectById(sourceId);if(!source||!domain||domain.kind!=='domain'){message('Choose an object and a paired fundamental domain.',true);return null;}
 depth=Math.max(1,Math.min(4,Math.floor(depth)));const records=groupOrbitRecords(domain,depth,mode);if(records.length>250){message(`This orbit needs ${records.length} copies; reduce the depth.`,true);return null;}
 const before=snapshot(),controller=newObject('groupOrbit',{parents:[sourceId,domainId],depth,mode,clipMode});
 for(const rec of records){const props={parents:[sourceId,domainId,controller.id],word:rec.signed,orbitId:controller.id,orbitLevel:rec.level,style:source.style,override:source.override?{...source.override}:undefined};if(clipMode==='domain')props.clipId=domainId;else if(clipMode==='view')props.viewClip=true;newObject('groupImage',props);}
 selected=new Set([controller.id]);commit(before);message(`Orbit: ${records.length} linked copies through layer ${depth}.`);return controller;
}
function appendGroupObjectControls(root,targets){
 if(targets.length!==1)return;const o=targets[0],domains=surfaceDomains();if(o.type==='wrappedGeodesic')return;
 if(!domains.length||o.type==='fundamental'||o.type==='groupOrbit')return;
 const domainControl=(id=>{const lab=document.createElement('label');lab.className='ovrow';lab.textContent='Group action';const select=document.createElement('select');select.id=id;for(const d of domains)select.appendChild(new Option(domainClipOptionName(d),d.id));select.value=o.clipId&&domains.some(d=>d.id===o.clipId)?o.clipId:domains[0].id;lab.appendChild(select);root.appendChild(lab);return select;});
 if(['geodesic','segment','ray'].includes(o.type)){const select=domainControl('wrapDomain'),button=document.createElement('button');button.type='button';button.id='continuePairings';button.className='wide small';button.textContent='Continue through pairings';button.onclick=()=>continueThroughPairings(o.id,select.value);root.appendChild(button);}
 if(!['wrappedGeodesic','groupImage'].includes(o.type)){
  const select=domainControl('orbitDomain'),depth=document.createElement('input');depth.id='orbitDepth';depth.type='number';depth.min='1';depth.max='4';depth.step='1';depth.value='2';const dr=document.createElement('label');dr.className='ovrow';dr.textContent='Orbit depth';dr.appendChild(depth);root.appendChild(dr);
  const mode=document.createElement('select');mode.id='orbitMode';mode.innerHTML='<option value="corona">vertex-corona layers</option><option value="word">word length</option>';const mr=document.createElement('label');mr.className='ovrow';mr.textContent='Depth convention';mr.appendChild(mode);root.appendChild(mr);
  const clip=document.createElement('select');clip.id='orbitClip';clip.innerHTML='<option value="domain">clip to domain</option><option value="view">clip to view</option><option value="none">unclipped</option>';const cr=document.createElement('label');cr.className='ovrow';cr.textContent='Orbit copies';cr.appendChild(clip);root.appendChild(cr);
  const button=document.createElement('button');button.type='button';button.id='createOrbit';button.className='wide small';button.textContent='Create group orbit';button.onclick=()=>createOrbit(o.id,select.value,{depth:Number(depth.value),mode:mode.value,clipMode:clip.value});root.appendChild(button);
 }
}
function isometryInspector(root,o){field(root,'Name',o.label,v=>{const b=snapshot();o.label=v;commit(b);});const title=document.createElement('h3');title.textContent=ISOMETRY_TYPES[o.mode]||'Isometry';root.appendChild(title);
 if(o.mode==='rotate')angleField(root,'Angle',o.angle,v=>{const b=snapshot();o.angle=v;commit(b);});
 if(o.mode==='translate'||o.mode==='glide')exactField(root,'Signed length',o.distance,v=>{const b=snapshot();o.distance=v;commit(b);});
 if(o.mode==='parabolic')exactField(root,'Half-plane parameter t (z ↦ z + t at the ideal point)',o.t,v=>{const b=snapshot();o.t=v;commit(b);});
 if(o.mode==='pair'||o.mode==='matrix'){const row=document.createElement('label');row.className='row';const box=document.createElement('input');box.type='checkbox';box.checked=!!o.reflected;box.onchange=()=>{const b=snapshot();o.reflected=box.checked;commit(b);};row.append(box,document.createTextNode(o.mode==='pair'?' orientation-reversing map':' apply after conjugating z (PGL(2,ℝ))'));root.appendChild(row);}
 if(o.mode==='matrix'){
  const row=document.createElement('label');row.textContent='Matrix chart';const chart=document.createElement('select');for(const[value,text]of[['uhp','SL(2,R) / PGL(2,R), half-plane'],['disk','PSL(2,C), disk SU(1,1)']]){const op=document.createElement('option');op.value=value;op.textContent=text;chart.appendChild(op);}chart.value=o.matrixChart||'uhp';chart.onchange=()=>{const b=snapshot();o.matrixChart=chart.value;commit(b);};row.appendChild(chart);root.appendChild(row);
  if(o.matrixChart==='disk'){for(const[index,name]of[[0,'a'],[1,'b']]){exactField(root,'Re '+name+' (disk)',o.matrix[0][index],v=>{const b=snapshot();o.matrix[0][index]=v;commit(b);});if(!o.matrixImag)o.matrixImag=[[0,0],[0,0]];exactField(root,'Im '+name+' (disk)',o.matrixImag[0][index],v=>{const b=snapshot();o.matrixImag[0][index]=v;commit(b);});}}
  else for(let i=0;i<2;i++)for(let j=0;j<2;j++)exactField(root,`Matrix [${i+1},${j+1}] (half-plane)`,o.matrix[i][j],v=>{const b=snapshot();o.matrix[i][j]=v;commit(b);});
 }
 const refs=document.createElement('p');refs.className='small';refs.textContent=o.mode==='compose'?'Composition order: '+(o.components||[]).map(id=>(objectById(id)||{}).label||id).join(' ∘ '):'References: '+o.parents.map(id=>(objectById(id)||{}).label||id).join(', ');root.appendChild(refs);
 const info=ISO.info(resolve(o.id).transform),detail=document.createElement('div');detail.className='small';const terms=[`Type: ${info.kind}`,`Trace: ${fmt(info.trace)}`];if(info.length!==null)terms.push(`Translation length: ${fmt(info.length)}`);if(info.angle!==null)terms.push(`Rotation angle: ${formatAngle(info.angle,state.decimals,state.angleUnit).text}`);if(o.mode==='rotate'||o.mode==='parabolic')terms.push('Fixed point: '+((objectById(o.parents[0])||{}).label||o.parents[0]));else if(o.mode==='reflect'||o.mode==='translate'||o.mode==='glide')terms.push('Axis: '+((objectById(o.parents[0])||{}).label||o.parents[0]));terms.push('Half-plane matrix: '+info.matrix.map(row=>'['+row.map(x=>Number(x).toFixed(6)).join(', ')+']').join(' '));detail.textContent=terms.join('\n');detail.style.whiteSpace='pre-wrap';root.appendChild(detail);
}
let lastSelectionForTab='';
function updateInspector(){const root=$('inspector');const targets=editTargets(),o=targets[0],gtriController=o?.type==='gtri'?o:o?.groupId?objectById(o.groupId):null,gtriEditor=gtriController&&targets.every(t=>t===gtriController||t.groupId===gtriController.id)?gtriController:null;const stable=section=>section&&section.dataset.controllerId===gtriEditor.id&&section.dataset.internal===gtriEditor.internal&&section.dataset.revision===String(gtriEditor.gtriRevision||0)&&section.dataset.solutionIndex===String(gtriEditor.solutionIndex||0);if(!gtriEditor||!stable(root.querySelector('#gtriInspector')))root.replaceChildren();const selKey=[...selected].sort().join(',');if(selKey&&selKey!==lastSelectionForTab){lastSelectionForTab=selKey;if(activeTab!=='selection'&&activeTab!=='group'&&!(activeTab==='isometries'&&o?.type==='isometry'))showTab('selection');}else if(!selKey)lastSelectionForTab='';if(!targets.length){root.innerHTML='<span class="small">Nothing selected. Click objects or points.</span>';return;}
 if(targets.length>1&&!gtriEditor){const head=document.createElement('div');head.className='small multi';head.id='multiEdit';head.textContent=`${targets.length} objects selected — edits apply to all.`;root.appendChild(head);const ovHost=document.createElement('div');ovHost.id='overrides';root.appendChild(ovHost);overrideControls(ovHost,o,targets);
  const reset=document.createElement('button');reset.type='button';reset.id='resetAll';reset.className='wide';reset.textContent='Reset all overrides';reset.onclick=()=>resetAllOverrides(targets.map(x=>x.id));root.appendChild(reset);appendResetLabelPosition(root,targets);appendAngleArcRadiusControl(root,targets);return;}
 const regular=regularPolygonDescription(o);if(regular){const note=document.createElement('div');note.className='small';note.id='polygonInspectorKind';note.textContent=regular;root.appendChild(note);}
 if(o.type==='isometry'){isometryInspector(root,o);return;}
field(root,'Label',o.label,v=>{const b=snapshot();o.label=v;commit(b);});
 if(o.type==='measure'){const row=document.createElement('label');row.textContent='Value display';const select=document.createElement('select');select.id='valueDisplay';select.setAttribute('aria-label','Measurement value display');for(const[value,text]of[['default','use Settings default'],['decimal','decimal'],['exact','exact when possible']]){const op=document.createElement('option');op.value=value;op.textContent=text;select.appendChild(op);}select.value=o.valueDisplay||'default';select.onchange=()=>{const b=snapshot();o.valueDisplay=select.value;commit(b);};row.appendChild(select);root.appendChild(row);}
 const ovHost=document.createElement('div');ovHost.id='overrides';root.appendChild(ovHost);overrideControls(ovHost,o,targets);
 const resetAll=document.createElement('button');resetAll.type='button';resetAll.id='resetAll';resetAll.className='wide small';resetAll.textContent='Reset all overrides';resetAll.disabled=!o.override;resetAll.onclick=()=>resetAllOverrides(targets.map(x=>x.id));root.appendChild(resetAll);appendResetLabelPosition(root,targets);appendAngleArcRadiusControl(root,targets);
 if(o.type==='point'&&!o.parents.length){exactField(root,'x (disk formula)',o.x,v=>{const b=snapshot();o.x=v;commit(b);});exactField(root,'y (disk formula)',o.y,v=>{const b=snapshot();o.y=v;commit(b);});}
 if(o.type==='circle'&&o.mode!=='three')exactField(root,'Exact hyperbolic radius',o.radius,v=>{const b=snapshot();o.radius=v;commit(b);});
 if(o.type==='hypercycle'&&o.distance)exactField(root,'Exact distance',o.distance,v=>{const b=snapshot();o.distance=v;commit(b);});
 if(o.type==='horocycle'&&o.level)exactField(root,'Busemann level',o.level,v=>{const b=snapshot();o.level=v;commit(b);});
 if(o.type==='image'&&o.mode==='rotate')angleField(root,'Angle',o.angle,v=>{const b=snapshot();o.angle=v;commit(b);});
 if(o.type==='image'&&o.mode==='translate')exactField(root,'Translation distance',o.distance,v=>{const b=snapshot();o.distance=v;commit(b);});
 if(o.type==='text'){textControls(root,o,'inspector');}
 if(gtriEditor){if(!stable(root.querySelector('#gtriInspector')))gtriInspector(root,gtriEditor);}else{if(o.type==='fundamental')fundamentalSelectionInspector(root,o);else if(o.type==='coordinateGrid')coordinateGridInspector(root,o);}
 const r=resolve(o.id),info=document.createElement('div');info.className='small';if(r){if(r.kind==='circle')info.textContent=`r = ${o.radius&&!H.isNumericExpr(o.radius)?H.pretty(o.radius)+' = ':''}${fmt(r.radius)}; Euclidean centre (${fmt(r.circle.center.x)}, ${fmt(r.circle.center.y)}), radius ${fmt(r.circle.radius)}`;else if(r.kind==='measure')info.textContent=r.text;else if(r.kind==='commonPerp')info.textContent=r.geodesic?'distance = '+fmt(r.distance):'distance 0; no common perpendicular';else if(r.kind==='hypercycle')info.textContent='distance = '+fmt(r.distance);else if(r.kind==='point')info.textContent=`(${fmt(r.point.x)}, ${fmt(r.point.y)}); from origin: ${fmt(H.dist(H.C(),r.point))}`;}root.appendChild(info);
}
// Shift-click adds to, or removes from, the selection; a plain click replaces it.
function clickSelection(ev,id){if(id&&ev&&(ev.shiftKey||ev.ctrlKey||ev.metaKey)){const units=selectionUnits([id],!ev.altKey),whole=units.every(id=>selected.has(id));const next=new Set(selected);for(const id of units)whole?next.delete(id):next.add(id);selected=next;schedule();return true;}return false;}
// Stacking operates on drawing units, not dependency order. Other layers and saved isometries stay in place.
function stackingDrawable(o){return!['group','gtri','isometry'].includes(o.type);}
function stackingUnits(){const units=[],consumed=new Set();for(const o of state.objects){if(consumed.has(o.id))continue;const root=outermostGroupRoots([o.id])[0],members=root?groupDescendants(root):null,controller=o.type==='gtri'?o:o.groupId?objectById(o.groupId):null,objects=state.objects.filter(x=>members?members.has(x.id):controller?.type==='gtri'?x.id===controller.id||x.groupId===controller.id:x.id===o.id);for(const x of objects)consumed.add(x.id);const layers=new Set(objects.filter(stackingDrawable).map(x=>x.layer));units.push({objects,layer:layers.size===1?[...layers][0]:null,drawable:objects.some(stackingDrawable)});}return units;}
function stackingPlan(action,ids=editTargets().map(o=>o.id)){if(!['front','forward','backward','back'].includes(action)||!ids.length)return null;const units=stackingUnits(),expanded=new Set(selectionWithGroupRoots(selectionUnits(ids))),chosen=new Set(units.filter(u=>u.drawable&&u.objects.some(o=>expanded.has(o.id))));if(!chosen.size)return null;const layers=[...new Set([...chosen].map(u=>u.layer).filter(layer=>layer!==null))],replacements=new Map();let changed=false;
 for(const layer of layers){const order=units.filter(u=>u.drawable&&u.layer===layer);let next;if(action==='front'||action==='back'){const yes=order.filter(u=>chosen.has(u)),no=order.filter(u=>!chosen.has(u));next=action==='front'?[...no,...yes]:[...yes,...no];}else{next=order.slice();if(action==='forward'){for(let i=next.length-2;i>=0;i--)if(chosen.has(next[i])&&!chosen.has(next[i+1]))[next[i],next[i+1]]=[next[i+1],next[i]];}else for(let i=1;i<next.length;i++)if(chosen.has(next[i])&&!chosen.has(next[i-1]))[next[i-1],next[i]]=[next[i],next[i-1]];}if(next.some((u,i)=>u!==order[i]))changed=true;replacements.set(layer,next);}
 if(!changed)return null;const queues=new Map([...replacements].map(([layer,order])=>[layer,order.slice()])),objects=[];for(const u of units){const replacement=u.drawable&&queues.has(u.layer)?queues.get(u.layer).shift():u;objects.push(...replacement.objects);}return objects;}
function stackingOrder(action,ids=editTargets().map(o=>o.id)){finishNudgeBurst();const objects=stackingPlan(action,ids);if(!objects)return false;const before=snapshot();state.objects=objects;commit(before);return true;}
function syncStackingControls(){for(const[button,action]of[['bringFrontBtn','front'],['bringForwardBtn','forward'],['sendBackwardBtn','backward'],['sendBackBtn','back']])if($(button))$(button).disabled=!stackingPlan(action);}
function nudgeKeyboardWidget(target){return!!(target&&target.nodeType===1&&(target.isContentEditable||target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="menu"],[role="dialog"],dialog,[role="tablist"],.menubar')));}
function nudgeFreePoints(){if(!selected.size)return[];const ids=selectionUnits([...selected]);if(ids.some(id=>{const o=objectById(id);return o&&layerLocked(o);}))return[];return freePointIdsForSelection([...selected][0]).filter(id=>{const o=objectById(id);return o&&!layerLocked(o);});}
function nudgeSelectionByScreen(dx,dy){if(tool!=='select'||textEditor||drag||!selected.size||!Number.isFinite(dx)||!Number.isFinite(dy)||!dx&&!dy)return false;const key=[...selected].join('\u0000');if(nudgeBurst&&(nudgeBurst.key!==key||performance.now()-nudgeBurst.last>=600))finishNudgeBurst();const planned=[];
 for(const id of nudgeFreePoints()){const point=objectById(id),start=toScreen(pointValue(point));if(!Number.isFinite(start.x)||!Number.isFinite(start.y))continue;let q=fromScreen({x:start.x+dx,y:start.y+dy});if(!Number.isFinite(q.x)||!Number.isFinite(q.y))continue;if(point.ideal){if(H.abs(q)<1e-12)continue;q=H.unit(q);}else if(state.view.model!=='halfplane'&&H.abs(q)>.999999)q=H.scale(q,.999999/H.abs(q));planned.push({point,q});}
 if(!planned.length)return false;const before=snapshot();for(const{point,q}of planned){point.x=numberExpr(q.x);point.y=numberExpr(q.y);}if(snapshot()===before)return false;if(!nudgeBurst)nudgeBurst={before,key,last:performance.now(),dirty:state.dirty};else nudgeBurst.last=performance.now();clearTimeout(nudgeBurstTimer);nudgeBurstTimer=setTimeout(finishNudgeBurst,600);state.dirty=true;syncHeader();refreshMeasurements();schedule();return true;}
function nudgeKeyEvent(ev){const directions={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]},direction=directions[ev.key];if(!direction||tool!=='select'||!selected.size||textEditor||drag||ev.ctrlKey||ev.metaKey||ev.altKey||nudgeKeyboardWidget(ev.target))return false;const step=ev.shiftKey?10:1;if(!nudgeSelectionByScreen(direction[0]*step,direction[1]*step))return false;ev.preventDefault();return true;}
