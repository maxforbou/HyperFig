function resolve(id,stack=new Set()){
 if(renderCache.has(id))return renderCache.get(id);const o=objectById(id);if(!o)return null;if(stack.has(id))throw Error('Dependency cycle at '+id);stack.add(id);
 const P=i=>{const r=resolve(o.parents[i],stack);return r&&r.point}, G=i=>{const r=resolve(o.parents[i],stack);return r&&r.geo};let r=null;
 try{switch(o.type){
 case'point':{let p;if(o.staticPoint)p=o.staticPoint;else if(o.mode==='midpoint'){let a,b;if(o.parents.length===1){const side=resolve(o.parents[0],stack);a=side.from;b=side.to;}else{a=P(0);b=P(1);}if(!a||!b)throw Error('Midpoint needs two endpoints');if(Math.abs(H.abs(a)-1)<1e-7||Math.abs(H.abs(b)-1)<1e-7)throw Error('No hyperbolic midpoint exists when either point is ideal.');p=H.geodesicMidpoint(H.geodesicFromPoints(a,b),a,b);}else if(o.mode==='onObject')p=projectPointOntoResult(pointValue(o),resolve(o.parents[0],stack));else if(o.mode==='intersection'){const near=pointValue(o);p=intersectionForResults(resolve(o.parents[0],stack),resolve(o.parents[1],stack),near);if(!p)throw Error('The two curves no longer meet inside the disk.');}else if(o.mode==='atDistance'){const a=P(0),g=G(1),f=H.canonical(g),x=f.phi(a).x,t=Math.tanh(H.artanh(x)+val(o.distance)/2);p=f.inv(H.C(t,0));}else p=pointValue(o);r={kind:'point',point:p};break;}
 case'segment':{const a=P(0),b=P(1),g=H.geodesicFromPoints(a,b);r={kind:'segment',points:H.geodesicSegmentSamples(g,a,b,48),from:a,to:b,geo:g};break;}
 case'ray':{const a=P(0);let end0,through;
  if(o.mode==='angleFrom'){const carrier=resolve(o.parents[1],stack),g=carrier&&carrier.geo;if(!g)throw Error('Choose a geodesic or ray for the base direction.');const start=H.pointToGeodesic(a,g).foot,guide=carrier.kind==='ray'?carrier.through:o.direction<0?g.endpoints[0]:g.endpoints[1],t=H.rot(H.tangentAt(g,start,guide),val(o.angle)),b=H.add(start,H.scale(t,.2)),geo=H.geodesicFromPoints(start,b),f=H.canonical(geo),end=f.inv(H.C(f.phi(b).x>=f.phi(start).x?1:-1,0));r={kind:'ray',points:H.geodesicSegmentSamples(geo,start,end,48),from:start,to:end,through:b,geo,angle:o.angle,direction:o.direction};break;}
  const b0=P(1),g0=H.geodesicFromPoints(a,b0),f0=H.canonical(g0);end0=f0.inv(H.C(f0.phi(b0).x>=f0.phi(a).x?1:-1,0));through=b0;r={kind:'ray',points:H.geodesicSegmentSamples(g0,a,end0,48),from:a,to:end0,through,geo:g0};break;}
 case'geodesic':{if(o.staticGeo){r={kind:'geodesic',geo:o.staticGeo,from:o.staticGeo.endpoints[0],to:o.staticGeo.endpoints[1]};break;}let a,b;
  if(o.mode==='angleFrom'){const carrier=resolve(o.parents[1],stack);a=P(0);const g=carrier&&carrier.geo;if(!g)throw Error('Choose a geodesic or ray for the base direction.');const start=H.pointToGeodesic(a,g).foot,guide=carrier.kind==='ray'?carrier.through:o.direction<0?g.endpoints[0]:g.endpoints[1],t=H.rot(H.tangentAt(g,start,guide),val(o.angle));b=H.add(start,H.scale(t,.2));r={kind:'geodesic',geo:H.geodesicFromPoints(start,b),from:start,to:b,angle:o.angle,direction:o.direction};break;}
  if(o.mode==='bisector'){const u=P(0),v=P(1),base=H.geodesicFromPoints(u,v),f=H.canonical(base),x=f.phi(u).x,y=f.phi(v).x,m=f.inv(H.C(Math.tanh((H.artanh(x)+H.artanh(y))/2),0)),z=f.phi(m).x;let q=Math.abs(z)<1e-8?{diameter:true,endpoints:[H.C(0,1),H.C(0,-1)]}:null;if(!q){const c=H.C(1/z,0),rr=Math.sqrt(Math.max(0,H.abs2(c)-1));q=H.geodesicFromPoints(H.C(c.x,rr),H.C(c.x,-rr));}a=f.inv(q.endpoints[0]);b=f.inv(q.endpoints[1]);}
  else if(o.mode==='angleBisector'){const u=P(0),v=P(1),w=P(2),f=z=>H.mobiusMinus(z,v),du=H.unit(f(u)),dw=H.unit(f(w)),d=H.unit(H.add(du,dw));a=v;b=H.mobiusPlus(v,d);}
  else if(o.mode==='perpendicular'){a=P(0);b=H.pointToGeodesic(a,G(1)).foot;}
  else{a=P(0);b=P(1);}r={kind:'geodesic',geo:H.geodesicFromPoints(a,b),from:a,to:b};break;}
 case'circle':{if(o.mode==='three'){const cc=H.circleThroughThree(P(0),P(1),P(2));r={kind:'circle',center:cc.center,radius:cc.radius,circle:cc.euclidean,radiusExpr:null};}else{const c=P(0),radius=val(o.radius),circle=H.hyperbolicCircle(c,radius);r={kind:'circle',center:c,radius,circle,radiusExpr:o.radius};}break;}
 case'polygon':r={kind:'polygon',points:o.parents.map((_,i)=>P(i))};break;
 case'hypercycle':{const geo=G(0),distance=o.distance?val(o.distance):H.pointToGeodesic(P(1),geo).distance;r={kind:'hypercycle',hypercycle:H.hypercycle(geo,distance),distance};break;}
 case'horocycle':{const xi=P(0),point=o.level?H.scale(xi,1-2*Math.exp(-val(o.level))/(1+Math.exp(-val(o.level)))):P(1);r={kind:'horocycle',horocycle:H.horocycle(xi,point),point,level:o.level};break;}
 case'commonPerp':r={kind:'commonPerp',...H.commonPerpendicular(G(0),G(1))};break;
 case'arc':{const base=resolve(o.parents[0],stack),a=P(1),b=P(2),branches=samplesFor(base);let best=[];for(const branch of branches){const ia=nearestIndex(branch,a),ib=nearestIndex(branch,b);const direct=[];if(ia<=ib)for(let i=ia;i<=ib;i++)direct.push(branch[i]);else for(let i=ia;i>=ib;i--)direct.push(branch[i]);const wrap=ia<=ib?[...branch.slice(ia),...branch.slice(0,ib+1)]:[...branch.slice(ib),...branch.slice(0,ia+1)];best=wrap.length&&wrap.length<direct.length?wrap:direct;if(best.length)break;}r={kind:'arc',points:base.geo?H.geodesicSegmentSamples(base.geo,a,b,24):best,from:a,to:b,geo:base.geo};break;}
 case'freeGeometry':r=o.staticResult||null;break;
 case'isometry':r={kind:'isometry',mode:o.mode,transform:isometryTransform(o,stack)};break;
 case'image':{const src=resolve(o.parents[0],stack),tr=transformFunction(o);r=transformResult(src,tr);break;}
 case'measure':r=measureResult(o);break;
 case'text':{const at=textPosition(o);r=at?{kind:'text',point:at.point,text:String(o.text??''),math:!!o.math}:{kind:'text',missing:true,text:String(o.text??''),math:!!o.math};break;}
 case'tessellation':r={kind:'tessellation',tessellation:regularTilingResult(o)};break;
 case'wrappedGeodesic':r=wrappedGeodesicResult(o);break;
 case'groupImage':{const src=resolve(o.parents[0]),domain=resolve(o.parents[1]);let transform=ISO.identity();for(const k of o.word||[]){const pair=domain.pairs[Math.abs(k)-1];transform=ISO.compose(transform,groupWordMap(pair,domain.domain,k<0));}r=transformResult(src,z=>ISO.apply(transform,z));break;}
 case'groupOrbit':r={kind:'groupOrbit',depth:o.depth,clipMode:o.clipMode};break;
 case'triangleTiling':r={kind:'triangleTiling',tiling:triangleTilingResult(o),draw:o.draw||'triangles',colouring:o.colouring||'checkerboard',shadeABC:!!o.shadeABC};break;
 case'coordinateGrid':{const grid=gridResolve(o);r={kind:'coordinateGrid',mode:o.mode,items:grid.items,showAxis:o.axisMain};break;}
 case'gtri':r={kind:'gtri',solution:o.solution,internal:o.internal};break;
 case'fundamental':r=domainResult(o);break;
 default:r=null;
 }}catch(e){r={kind:'error',error:e.message};}
 stack.delete(id);renderCache.set(id,r);return r;
}
// ---- Generalized triangles: one canonical GTRI solution becomes ordinary HyperFig objects. ----
const GTRI_VARIANTS=['III','IIU','×IIU','IUU','×IUU','UUU','×UUU'];
const GTRI_VERTEX_NAMES=['α','β','γ'],GTRI_SIDE_NAMES=['a','b','c'],GTRI_TEX_NAMES=['\\alpha','\\beta','\\gamma'];
function gtriInternal(name){return name;}
function gtriDef(name){return{name,types:[...name],ideal:[...name].filter(t=>'A'.includes(t)).length,dof:3-[...name].filter(t=>'A'.includes(t)).length,crossable:name.includes('U')};}
const gtriIdentity=()=>({a:H.C(1,0),b:H.C()});
function gtriCompose(s,t){return{a:H.add(H.mul(s.a,t.a),H.mul(s.b,H.conj(t.b))),b:H.add(H.mul(s.a,t.b),H.mul(s.b,H.conj(t.a)))};}
function gtriApply(t,z){return H.div(H.add(H.mul(t.a,z),t.b),H.add(H.mul(H.conj(t.b),z),H.conj(t.a)));}
function gtriMobius(z){return{a:H.C(1,0),b:z};}
function gtriTranslate(a,b){return gtriCompose(gtriMobius(b),gtriMobius(H.neg(a)));}
function gtriRotate(theta){return{a:H.rot(H.C(1,0),theta/2),b:H.C()};}
function gtriAbout(z,t){return gtriCompose(gtriTranslate(H.C(),z),gtriCompose(t,gtriTranslate(z,H.C())));}
function gtriDefault(variant){
 const crossed=variant.startsWith('×'),base=variant.replace('×','');if(crossed)return({IIU:[.6,null,2.8,1.18,null,null],IUU:[null,.4,2.8,1.52,null,null],UUU:[null,null,null,.46,-1.56,2.38]}[base]).map(x=>x==null?null:H.Num(x));
 const v={III:[.7,.8,.9],IIU:[1,.9,.5],IUU:[1,.9,.7],UUU:[.9,.9,.9]}[base];return v.concat([null,null,null]).slice(0,6).map(x=>x==null?null:H.Num(x));
}
function gtriText(e){if(e==null)return'';if(H.isNumericExpr(e))return String(Number(e.v));return H.pretty(e);}
function gtriInternalFromData(base,given){const types=[...base];
 for(let i=0;i<3;i++){if(types[i]==='A')continue;const term=given[i];if(!term)continue;try{const value=val(term);if(Number.isFinite(value)&&Math.abs(value)<=1e-12)types[i]='A';}catch(e){}
 }
 return types.join('');
}
function gtriModeBase(variant){return [...String(variant).replace('×','')].map(t=>t==='I'?'I':'U').join('');}
function gtriRead(variant,prefix){
 const controls=document.querySelectorAll('[data-gt-mode-vertex]'),base=controls.length?[0,1,2].map(k=>document.querySelector(`[data-gt-mode-vertex="${k}"].active`)?.dataset.gtMode||'U').join(''):gtriModeBase(variant),ideal=new Set(),given=Array(6).fill(null);
 for(let i=0;i<6;i++){const el=$(prefix+i),text=el?el.value.trim():'';if(!text)continue;
  given[i]=i<3&&base[i]==='I'?parseAngleExpr(text):H.parseExpr(text);
 }
 const internal=gtriInternalFromData(base,given),crossed=base.includes('U')&&!!$('gtCrossed')?.checked;
 for(const[k,t]of internal.split('').entries())if(t==='A'&&base[k]!=='A')ideal.add(k);
 return{variant:(crossed?'×':'')+internal,crossed,base,ideal:[...ideal],internal,given};
}
function gtriVertexModeChanged(){
 const base=[0,1,2].map(k=>document.querySelector(`[data-gt-mode-vertex="${k}"].active`)?.dataset.gtMode||'U').join('');$('gtCrossedRow').hidden=!base.includes('U');if(!base.includes('U'))$('gtCrossed').checked=false;
 for(let k=0;k<3;k++){const field=$('gtQ'+k);field.title='0 = asymptotic (ideal)'+(base[k]==='I'?', π/2 = right angle':'');field.placeholder=base[k]==='I'?'pi/3 or 0':'0';}
 const data=gtriRead(gtriToolState().variant,'gtQ'),tool=gtriToolState();tool.pendingPlacement=false;gtriPlacementCursor=null;tool.internal=data.internal;tool.crossed=data.crossed;tool.ideal=data.ideal;
 renderGtriDiagram({...tool,internal:data.internal,crossed:data.crossed});gtriNormalPrompt();schedule();
}
function gtriNumbers(given){return given.map(e=>e==null?null:val(e));}
function gtriSolveData(data){
 const given=data.given.map((e,i)=>data.ideal.includes(i)?H.Num(0):e),result=GTRI.solve(gtriDef(data.internal),data.crossed,gtriNumbers(given));
 return {...result,solutions:(result.solutions||[]).map(s=>({...s,pattern:gtriDef(data.internal)}))};
}
const GTRI_NORMAL_PROMPT='Give 3 data (0 = ideal, π/2 = right angle)';
function gtriSetStatus(text,kind=''){const host=$('gtStatus');host.textContent=text;host.title=text;host.className='small'+(kind?' '+kind:'');host.dataset.status=kind||'prompt';toolInstruction(text,kind==='error');}
function gtriNormalPrompt(){gtriSetStatus(GTRI_NORMAL_PROMPT);if($('gtAlternative'))$('gtAlternative').replaceChildren();}
function gtriResultMessage(result){if(result.ok)return result.solutions.length===1?'1 solution: click on the canvas to place it':`${result.solutions.length} solutions: pick one, then click to place it`;const text=result.error||'No solution.';if(/Enter exactly \d+ finite/.test(text))return GTRI_NORMAL_PROMPT;if(/Angles must be finite/.test(text))return 'Angles: give finite values 0 < θ < π';if(/Lengths must be finite/.test(text))return 'Sides: give finite nonzero lengths';if(/angle sum must be less/.test(text))return 'No solution: angles sum to π or more';return text;}
function gtriPutMessage(host,result,onAlternative){gtriSetStatus(gtriResultMessage(result),result.ok?'success':'error');const actions=$('gtAlternative');actions.replaceChildren();if(result.alternative){const alt=result.alternative,b=document.createElement('button');b.id=host.id+'Alt';b.textContent=`Switch to ${alt.crossed?'×':''}${host.dataset.base||'IUU'}`;b.onclick=onAlternative;actions.appendChild(b);}}
let gtriPlacementCursor=null;
function cancelGtriPlacement(reset=true){const tool=gtriToolState();tool.pendingPlacement=false;gtriPlacementCursor=null;$('selectionLayer')?.querySelectorAll('[data-gtri-ghost]').forEach(e=>e.remove());if(reset)gtriNormalPrompt();schedule();}
function drawGtriPlacementGhost(host){const toolState=gtriToolState();if(tool!=='generalizedTriangle'||!toolState.pendingPlacement||!toolState.result?.ok||!gtriPlacementCursor)return;const solution=toolState.result.solutions[Math.min(toolState.solutionIndex||0,toolState.result.solutions.length-1)];if(!solution)return;
 try{const f=GTRI.figure(solution),motion=gtriTranslate(H.C(),gtriPlacementCursor),T=z=>gtriApply(motion,z),group=el('g',{'data-gtri-ghost':'1',opacity:'.5','pointer-events':'none'},host),path=(points,colour,width=1.2,close=false)=>{const d=pathD(points.map(T),close,state.view.model==='klein');if(d)el('path',{d,fill:'none',stroke:colour,'stroke-width':width,'stroke-dasharray':'6 4','data-gtri-ghost-part':'curve'},group);};
  for(const g of f.geodesics)path(H.sampleGeodesic(H.geodesicFromPoints(g.a,g.b)),styleColor('construction'),1);
  for(const g of f.orthogeodesics)if(g)path(H.sampleGeodesic(H.geodesicFromPoints(g.a,g.b)),styleColor('measurement'),1);
  for(const side of f.sides)if(side.a&&side.b){const g=f.geodesics[side.line];path(H.geodesicSegmentSamples(H.geodesicFromPoints(g.a,g.b),side.a,side.b,24),styleColor('main'),1.4);}
  const outline=[];for(const i of[0,2,1])for(const z of[f.sides[i].a,f.sides[i].b])if(z&&(!outline.length||H.abs(H.sub(outline.at(-1),z))>1e-8))outline.push(z);if(outline.length>2&&H.abs(H.sub(outline[0],outline.at(-1)))<1e-8)outline.pop();if(outline.length>=3){const d=pathD(polygonGeodesicOutline(outline,'disk').map(T),true,state.view.model==='klein');if(d)el('path',{d,fill:styleColor('main'),'fill-opacity':.12,stroke:'none','data-gtri-ghost-part':'fill'},group);}
  for(const point of f.points)if(point){const p=toScreen(T(point));if(Number.isFinite(p.x)&&Number.isFinite(p.y))el('circle',{cx:p.x,cy:p.y,r:3,fill:H.abs(point)>=1-1e-7?'var(--canvas)':styleColor('main'),stroke:styleColor('main'),'stroke-width':1,'data-gtri-ghost-part':'point'},group);}
 }catch(e){}
}
function gtriInitialPart(o,spec){return{type:spec.type,parents:[],...spec,groupId:o.id,partKey:spec.key,label:spec.label??''};}
function gtriReconcile(controller){
 const data=gtriSolveData(controller);if(!data.ok)return data;const solutions=data.solutions;
 controller.solutions=solutions;controller.solutionIndex=Math.max(0,Math.min(controller.solutionIndex||0,solutions.length-1));controller.solution=solutions[controller.solutionIndex];
 const f=GTRI.figure(controller.solution),defs=controller.internal.split(''),existing=state.objects.filter(x=>x.groupId===controller.id),seen=new Set(),registry=[];
 const ensure=spec=>{seen.add(spec.key);let obj=existing.find(x=>x.partKey===spec.key);if(obj){for(const[k,v]of Object.entries(spec))if(!['type','key','style','override'].includes(k))obj[k]=v;}
  else obj=newObject(spec.type,gtriInitialPart(controller,spec));if(spec.style)obj.style=spec.style;if(spec.override)obj.override=spec.override;return obj;};
 const point=(key,z,ideal=false)=>{const obj=ensure({key,type:'point',x:numberExpr(z.x),y:numberExpr(z.y),ideal,label:'',visible:false,style:'main'});registry.push({id:obj.id,z});return obj.id;};
 const lookup=z=>{let best=null,bd=2e-7;for(const p of registry){const d=H.abs(H.sub(p.z,z));if(d<bd){bd=d;best=p.id;}}return best||point('extra'+registry.length,z);};
 const geo=(key,g)=>{const a=point(key+'a',g.a,true),b=point(key+'b',g.b,true);return ensure({key,type:'geodesic',parents:[a,b],label:'',style:'construction'}).id;};
 const segment=(key,geoId,a,b)=>ensure({key,type:'arc',parents:[geoId,a,b],label:'',style:'main'}).id;
 const measure=(key,parents,mode,value,name)=>ensure({key,type:'measure',parents,mode,show:true,annotateName:true,gtriValue:value,gtriName:name,style:'measurement'});
 const sideMeasures=[],geos={};
 for(let k=0;k<3;k++)geos['g'+k]=geo('g'+k,f.geodesics[k]);
 for(let k=0;k<3;k++)if(f.points[k])point('v'+k,f.points[k],defs[k]==='A','');
 for(let k=0;k<3;k++)if(defs[k]==='U'){
  geos['perp'+k]=geo('perp'+k,f.orthogeodesics[k]);
  for(const foot of f.feet[k])point('foot'+k+foot.line,foot.point,false,'');
  // The foot points are already in the registry under foot+k+line.
 }
 for(let i=0;i<3;i++){
  const side=f.sides[i];if(side.a&&side.b){const id=segment('side'+i,geos['g'+i],lookup(side.a),lookup(side.b));sideMeasures.push(id);measure('measure-side'+i,[id],'length',undefined,GTRI_SIDE_NAMES[i]);}
  if(defs[i]==='U'){const a=f.feet[i][0].point,b=f.feet[i][1].point,id=segment('perp-side'+i,geos['perp'+i],lookup(a),lookup(b));sideMeasures.push(id);measure('measure-perp'+i,[id],'length',undefined,GTRI_VERTEX_NAMES[i]);}
 }
 const outline=[];
 for(const idx of[0,2,1])for(const z of[f.sides[idx].a,f.sides[idx].b])if(z&&(!outline.length||H.abs(H.sub(outline[outline.length-1],z))>1e-8))outline.push(z);
 if(outline.length>1&&H.abs(H.sub(outline[0],outline[outline.length-1]))<1e-8)outline.pop();
 if(outline.length>=3)ensure({key:'area',type:'polygon',parents:outline.map(lookup),label:'',style:'main',override:{fill:'light',fillOpacity:.12}});
 for(let k=0;k<3;k++)if(defs[k]==='I'&&f.points[k]){
  const candidates=f.sides.flatMap(s=>s.line===k?[s.a,s.b]:[]).filter(Boolean),near=candidates.map(z=>({id:lookup(z),z})).filter(p=>H.abs(H.sub(p.z,f.points[k]))>1e-7);
  if(near.length<2){for(const line of[[1,2],[0,2],[0,1]][k])near.push({id:lookup(f.geodesics[line].a),z:f.geodesics[line].a});}if(near.length>=2){const pair=[[1,2],[0,2],[0,1]][k];measure('angle'+k,[geos['g'+pair[0]],geos['g'+pair[1]]],'angle',controller.solution.quantities[k],GTRI_VERTEX_NAMES[k]);}
 }
 for(const old of existing)if(!seen.has(old.partKey))state.objects=state.objects.filter(o=>o.id!==old.id);
 return{ok:true,solutions};
}
function ensureFoot(k,n){return'foot'+k+n;}
function gtriPlace(config,z){
 const base=(config.base||config.internal).replace('×',''),given=[...(config.given||[])],flagged=new Set(config.ideal||[]);
 for(const k of flagged){given[k]=H.Num(0);}
 const internal=[...gtriInternalFromData(base,given)].map((t,i)=>flagged.has(i)?'A':t).join('');
 const normalized={...config,base,given,internal};
 window.__gtriInspectorDraft=null;const before=snapshot(),index=Math.max(0,Number(config.solutionIndex)||0),controller=newObject('gtri',{...normalized,solutions:[],solutionIndex:index,label:'Generalized triangle '+internal,transform:gtriTranslate(H.C(),z)});
 const result=gtriReconcile(controller);if(!result.ok){state.objects=state.objects.filter(o=>o.id!==controller.id&&o.groupId!==controller.id);return result;}selected=new Set([controller.id]);commit(before);cancelGtriPlacement();Object.assign(gtriToolState(),normalized,{pendingPlacement:false});gtriFillForm(gtriToolState());message(`${controller.internal} placed · drag to translate; Shift-drag to rotate.`);return result;
}
function gtriOpenHash(){if(!location.hash.startsWith('#gtri='))return false;let data;try{data=JSON.parse(decodeURIComponent(location.hash.slice(6)));}catch(e){message('Invalid generalized-triangle link: '+e.message,true);return false;}
 const variant=data.variant||((data.crossed?'×':'')+(data.pattern||'UUU'));if(!GTRI_VARIANTS.includes(variant)){message('Unknown generalized-triangle pattern.');return false;}const base=variant.replace('×',''),ideal=Array.isArray(data.ideal)?data.ideal:[];
 const config={variant,base,crossed:variant.startsWith('×'),ideal,internal:[...base].map((t,i)=>ideal.includes(i)?'A':t).join(''),given:Array.from({length:6},(_,i)=>data.given&&data.given[i]!=null&&data.given[i]!==''?(i<3&&base[i]==='I'?parseAngleExpr(data.given[i]):H.parseExpr(data.given[i])):null),solutionIndex:Number(data.solutionIndex||0)};
 const tool=gtriToolState();Object.assign(tool,config);setTool('generalizedTriangle');gtriFillForm(tool);setToolOptionsOpen(true);const result=gtriPlace(config,H.C());if(result.ok)message(`${config.internal} opened from HyperTrig.`);return result.ok;
}
const GTRI_SHOWCASE={III:[.7,.8,.9],IIU:[1.2,1.2,.6],IUU:[1.3,.7,.8],UUU:[.9,.9,.9]},GTRI_SHOWCASE_CROSSED={IIU:[.08,3.02,1.73],IUU:[3,.08,1.73],UUU:[.68,2.03,.68]};
function gtriPatternIcon(name,crossed){
 const vertices=(crossed?GTRI_SHOWCASE_CROSSED:GTRI_SHOWCASE)[name],f=GTRI.figure({pattern:name,crossed,gramCrossed:crossed,vertices}),T=z=>{const q=H.klein(z);return{x:32+23*q.x,y:26-23*q.y}},point=q=>`${q.x.toFixed(2)},${q.y.toFixed(2)}`;
 let body='';for(const g of f.geodesics){const a=T(g.a),b=T(g.b);body+=`<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="currentColor" opacity=".7"/>`;}
 for(let k=0;k<3;k++)if(f.orthogeodesics[k]){const a=T(f.feet[k][0].point),b=T(f.feet[k][1].point);body+=`<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="var(--accent)" stroke-width="1.4"/>`;}
 const corners=[];for(const i of[0,2,1])for(const z of[f.sides[i].a,f.sides[i].b])if(z&&(!corners.length||H.abs(H.sub(corners[corners.length-1],z))>1e-8))corners.push(z);if(corners.length>2)body+=`<polygon points="${corners.map(z=>point(T(z))).join(' ')}" fill-rule="nonzero" fill="var(--accent)" fill-opacity=".18" stroke="var(--accent)" stroke-width="1.3"/>`;
 for(let k=0;k<3;k++)if(f.points[k]){const q=T(f.points[k]);body+=name[k]==='A'?`<circle cx="${q.x}" cy="${q.y}" r="2" fill="var(--panel)" stroke="var(--accent)"/>`:`<circle cx="${q.x}" cy="${q.y}" r="1.9" fill="var(--accent)"/>`;}
 return `<svg viewBox="0 0 64 52" aria-hidden="true"><circle cx="32" cy="26" r="23" fill="none" stroke="currentColor" opacity=".7"/>${body}</svg>`;
}
function gtriChooseVariant(variant){cancelGtriPlacement();const tool=gtriToolState();tool.variant=variant;tool.base=variant.replace('×','');tool.crossed=variant.startsWith('×');tool.given=gtriDefault(variant);tool.ideal=[];gtriFillForm(tool);}
function gtriBuildPatterns(){
 const host=$('gtFields');for(const b of host.querySelectorAll('[data-gt-mode]'))b.onclick=()=>{const k=Number(b.dataset.gtModeVertex),mode=b.dataset.gtMode;for(const other of host.querySelectorAll(`[data-gt-mode-vertex="${k}"]`)){const on=other.dataset.gtMode===mode;other.classList.toggle('active',on);other.setAttribute('aria-pressed',String(on));}gtriVertexModeChanged();};
 $('gtCrossed').onchange=()=>gtriVertexModeChanged();
}
function gtriToolState(){return window.__gtriTool||(window.__gtriTool={variant:'UUU',ideal:[],given:gtriDefault('UUU'),result:null,solutionIndex:0,pendingPlacement:false});}
function renderGtriDiagram(data){
 const host=$('gtDiagram');if(!host)return;const base=data.internal||gtriInternalFromData(data.variant.replace('×',''),data.given),crossed=data.crossed??data.variant.startsWith('×');
 host.dataset.pattern=(crossed?'×':'')+base;try{host.innerHTML=GTRIDiagram.svg(base,!!crossed);GTRIDiagram.bind(host,[...$('gtFields').querySelectorAll('[data-gd-feature]')]);}catch(e){host.textContent=e.message;}
}
function gtriFillForm(data){
 const variant=data.variant||data.internal||'UUU',internal=data.internal||variant.replace('×',''),mode=data.base&&data.base.length===3?data.base:gtriModeBase(variant),crossed=!!data.crossed;
 $('gtVariant').value=variant;
 for(const b of document.querySelectorAll('[data-gt-mode]')){const k=Number(b.dataset.gtModeVertex),on=b.dataset.gtMode===mode[k];b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));}
 $('gtCrossedRow').hidden=!mode.includes('U');$('gtCrossed').checked=mode.includes('U')&&crossed;
 for(let i=0;i<6;i++){const field=$('gtQ'+i);if(!field)continue;field.value=gtriText(data.given[i]);field.dataset.gdFeature=GTRIDiagram.NAMES[i];field.closest('.gt-unit,label').style.setProperty('--gd-color',i<3?'var(--accent)':'#1769aa');field.title='0 = asymptotic (ideal)'+(i<3&&mode[i]==='I'?', π/2 = right angle':'');field.placeholder=i<3&&mode[i]==='I'?'pi/3 or 0':'0';field.disabled=i>=3&&internal[i-3]==='A';field.closest('.gt-unit').style.display=internal[i]==='A'?'none':'';}
 renderGtriDiagram({...data,internal,crossed});
}
function gtriSolveTool(){const data=gtriRead($('gtVariant').value,'gtQ'),result=gtriSolveData(data),tool=gtriToolState();tool.variant=data.variant;Object.assign(tool,data,{result,solutionIndex:0,pendingPlacement:result.ok});gtriPlacementCursor=result.ok?H.C():null;gtriPutMessage($('gtStatus'),result,()=>{tool.variant=tool.variant.startsWith('×')?tool.variant.slice(1):'×'+tool.variant;tool.crossed=tool.variant.startsWith('×');tool.given=result.alternative.vertices.map((x,i)=>i<3?H.Num(x):tool.given[i]);gtriFillForm(tool);gtriSolveTool();});const select=$('gtSolution');select.replaceChildren();result.solutions.forEach((s,i)=>{const op=document.createElement('option');op.value=i;op.textContent=i+1;select.appendChild(op);});$('gtSolutionRow').hidden=result.solutions.length<2;schedule();return result.ok;}
function gtriInitDiagramPanel(){
 let collapsed=false;try{collapsed=localStorage.getItem('hyperfig.gtriDiagramCollapsed')==='1';}catch(e){}
 const panel=document.createElement('section'),heading=document.createElement('div'),title=document.createElement('span'),collapse=document.createElement('button');panel.id='gtDiagramPanel';heading.className='gtri-panel-heading';title.textContent='Diagram';collapse.type='button';collapse.id='gtDiagramCollapse';collapse.setAttribute('aria-label',collapsed?'Show diagram':'Collapse diagram');collapse.textContent=collapsed?'+':'−';heading.append(title,collapse);panel.appendChild(heading);$('canvasWrap').appendChild(panel);panel.appendChild($('gtDiagram'));
 collapse.onclick=()=>{collapsed=!collapsed;try{localStorage.setItem('hyperfig.gtriDiagramCollapsed',collapsed?'1':'0');}catch(e){}collapse.textContent=collapsed?'+':'−';collapse.setAttribute('aria-label',collapsed?'Show diagram':'Collapse diagram');collapse.setAttribute('aria-expanded',String(!collapsed));$('gtDiagram').hidden=collapsed;};
 collapse.setAttribute('aria-expanded',String(!collapsed));$('gtDiagram').hidden=collapsed;panel.addEventListener('pointerdown',e=>e.stopPropagation());panel.addEventListener('pointerup',e=>e.stopPropagation());syncGtriDiagramPanel();
}
function syncGtriDiagramPanel(){const panel=$('gtDiagramPanel');if(panel)panel.hidden=tool!=='generalizedTriangle';}
gtriInitDiagramPanel();function gtriInitTool(){const host=$('gtFields');for(let i=0;i<6;i++){const lab=document.createElement(labelOrUnit(i)),input=document.createElement('input');
 function labelOrUnit(i){return i<3?'div':'label';}
 lab.className='gt-unit';lab.style.whiteSpace='nowrap';const main=document.createElement('span');main.className='gt-unit-main';lab.appendChild(main);main.append(document.createTextNode(i<3?GTRI_VERTEX_NAMES[i]+' ':GTRI_SIDE_NAMES[i-3]+' '));
 input.id='gtQ'+i;input.style.width='64px';main.appendChild(input);
 if(i<3){const modes=document.createElement('span');modes.className='gt-mode-toggle';modes.setAttribute('role','group');modes.setAttribute('aria-label',GTRI_VERTEX_NAMES[i]+' quantity mode');for(const[type,text]of[['I','Angle'],['U','Distance']]){const b=document.createElement('button');b.type='button';b.dataset.gtModeVertex=String(i);b.dataset.gtMode=type;b.dataset.gtModeText=text;b.textContent=text;b.title=(type==='I'?'Sides meet at a vertex; use the angle (0 or π/2 also accepted)':'Sides are ultraparallel; use their common-perpendicular length (0 also accepted)');b.setAttribute('aria-pressed','false');modes.appendChild(b);}lab.appendChild(modes);}
 if(i<3)input.oninput=()=>gtriVertexModeChanged();host.appendChild(lab);}
 gtriBuildPatterns();gtriFillForm(gtriToolState());gtriNormalPrompt();$('gtVariant').onchange=e=>gtriChooseVariant(e.target.value);$('gtSolve').onclick=gtriSolveTool;$('gtPlaceCentre').onclick=()=>{const tool=gtriToolState();if(tool.pendingPlacement&&tool.result?.ok)gtriPlace({...gtriRead($('gtVariant').value,'gtQ'),solutionIndex:tool.solutionIndex},H.C());};$('gtSolution').onchange=e=>{gtriToolState().solutionIndex=Number(e.target.value);schedule();};
}
function gtriInspector(root,controller){
 const section=document.createElement('section');section.id='gtriInspector';section.dataset.controllerId=controller.id;section.dataset.internal=controller.internal;section.dataset.solutionIndex=String(controller.solutionIndex||0);section.dataset.revision=String(controller.gtriRevision||0);const title=document.createElement('h3');title.textContent='Generalized triangle';section.appendChild(title);
 const oldDraft=window.__gtriInspectorDraft?.id===controller.id?window.__gtriInspectorDraft:null,given=oldDraft?.values||controller.given,modeBase=oldDraft?.modes||controller.base||controller.internal;
 const modeButtons=[],fields=[];for(let i=0;i<6;i++){const lab=document.createElement('label');lab.textContent=(i<3?GTRI_VERTEX_NAMES[i]:GTRI_SIDE_NAMES[i-3])+' ';const f=document.createElement('input');f.id='gtEdit'+i;f.value=gtriText(given[i]);f.placeholder=i<3?GTRI_VERTEX_NAMES[i]:GTRI_SIDE_NAMES[i-3];fields.push(f);f.oninput=()=>saveDraft();lab.appendChild(f);
  if(i<3){const modes=document.createElement('span');modes.className='gt-mode-toggle';modes.setAttribute('role','group');modes.setAttribute('aria-label',GTRI_VERTEX_NAMES[i]+' quantity mode');for(const[type,text]of[['I','Angle'],['U','Distance']]){const b=document.createElement('button');b.type='button';b.dataset.gtEditMode=type;b.dataset.gtEditVertex=String(i);b.textContent=text;const on=(modeBase[i]==='I'?'I':'U')===type;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));b.onclick=()=>{for(const other of section.querySelectorAll(`[data-gt-edit-vertex="${i}"]`)){const active=other.dataset.gtEditMode===type;other.classList.toggle('active',active);other.setAttribute('aria-pressed',String(active));}const mode=sectionMode();crossLabel.hidden=!mode.includes('U');cross.checked=mode.includes('U')&&cross.checked;saveDraft();};modes.appendChild(b);modeButtons.push(b);}lab.appendChild(modes);}
  section.appendChild(lab);}
 const sectionMode=()=>fields.slice(0,3).map((f,i)=>section.querySelector(`[data-gt-edit-vertex="${i}"].active`)?.dataset.gtEditMode||'U').join('');
 const crossLabel=document.createElement('label'),cross=document.createElement('input');cross.type='checkbox';cross.id='gtEditCrossed';cross.checked=oldDraft?oldDraft.crossed:controller.internal.includes('U')&&!!controller.crossed;crossLabel.hidden=!modeBase.includes('U');cross.onchange=()=>saveDraft();crossLabel.append(cross,document.createTextNode(' Crossed'));section.appendChild(crossLabel);
 function saveDraft(){window.__gtriInspectorDraft={id:controller.id,values:fields.map(f=>f.value),modes:sectionMode(),crossed:cross.checked};}
 const apply=document.createElement('button');apply.id='gtApply';apply.textContent='Solve / update';section.appendChild(apply);
 const chooser=document.createElement('select');chooser.id='gtEditSolution';controller.solutions.forEach((sol,i)=>{const op=document.createElement('option');op.value=i;op.textContent=`Solution ${i+1}`;chooser.appendChild(op);});chooser.value=controller.solutionIndex;chooser.hidden=controller.solutions.length<2;section.appendChild(chooser);
 const hint=document.createElement('p');hint.className='small';hint.textContent='Drag to translate. Shift-drag to rotate. Individual vertices are fixed by the data.';section.appendChild(hint);
 apply.onclick=()=>{try{const base=sectionMode(),given=fields.map((f,i)=>f.value.trim()?(i<3&&base[i]==='I'?parseAngleExpr(f.value):H.parseExpr(f.value)):null),internal=gtriInternalFromData(base,given),ideal=[0,1,2].filter(k=>internal[k]==='A'&&base[k]!=='A');if(internal==='III'){const defaults=gtriDefault('III');for(let k=0;k<3;k++)given[k]??=defaults[k];}const next={...controller,variant:(cross.checked?'×':'')+internal,crossed:internal.includes('U')&&cross.checked,base,ideal,internal,given,solutionIndex:0};const r=gtriSolveData(next);if(!r.ok){message(r.error,true);return;}window.__gtriInspectorDraft=null;const before=snapshot();controller.gtriRevision=(controller.gtriRevision||0)+1;Object.assign(controller,next,{solutions:r.solutions});gtriReconcile(controller);commit(before);showTab('selection');message('Generalized triangle updated.');}catch(e){message(e.message,true);}};
 chooser.onchange=()=>{const before=snapshot();controller.solutionIndex=Number(chooser.value);controller.gtriRevision=(controller.gtriRevision||0)+1;gtriReconcile(controller);commit(before);message('Solution '+(controller.solutionIndex+1)+' selected.');};
 const idTitle=document.createElement('h3');idTitle.textContent='Identities used';section.appendChild(idTitle);
 for(const identity of GTRI.identities(gtriDef(controller.internal),controller.crossed,{solution:controller.solution,right:[]})){const row=document.createElement('div');row.className='small';row.textContent=identity.text+' ';const copy=document.createElement('button');copy.className='iconbtn';copy.textContent='Copy LaTeX';copy.onclick=()=>{copyText(identity.latex);};row.appendChild(copy);section.appendChild(row);}
 root.prepend(section);
}

const ISOMETRY_TYPES={reflect:'Reflection',rotate:'Rotation',translate:'Translation',glide:'Glide reflection',parabolic:'Parabolic',pair:'Two-point map',compose:'Composition',inverse:'Inverse',matrix:'Matrix'};
const ISOMETRY_NAME_PREFIX={reflect:'r',rotate:'ρ',translate:'t',glide:'g',parabolic:'p',pair:'m',compose:'c',inverse:'i',matrix:'M'},ISOMETRY_SUBSCRIPT='₀₁₂₃₄₅₆₇₈₉';
function autoIsometryName(mode,excludeId=null){const prefix=ISOMETRY_NAME_PREFIX[mode]||'g',used=new Set(state.objects.filter(o=>o.type==='isometry'&&o.id!==excludeId).map(o=>o.label));let n=1,name;do{const sub=String(n).replace(/\d/g,d=>ISOMETRY_SUBSCRIPT[+d]);name=prefix+sub;n++;}while(used.has(name));return name;}
function rotationAngleFromPoints(c,p,q){const a=H.mobiusMinus(p,c),b=H.mobiusMinus(q,c);if(H.abs(a)<1e-12||H.abs(b)<1e-12)throw Error('Choose points distinct from the rotation centre');return Math.atan2(H.cross(a,b),H.dot(a,b));}
function signedAxisDistance(g,p,q){const f=H.canonical(g),x=f.phi(p).x,y=f.phi(q).x,d=2*(H.artanh(y)-H.artanh(x));if(!Number.isFinite(d))throw Error('Choose finite points on the axis');return d;}
function parabolicMapData(xi,p,q){if(Math.abs(H.abs(xi)-1)>1e-6)throw Error('A parabolic isometry needs an ideal point');if(H.abs(p)>=1-1e-10||H.abs(q)>=1-1e-10)throw Error('Choose two finite points');const chart=z=>H.uhp(H.mul(H.conj(xi),z)),a=chart(p),b=chart(q),target=H.mul(xi,H.fromUhp(H.C(b.x,a.y))),t=b.x-a.x;if(!Number.isFinite(t))throw Error('The parabolic parameter is not finite');return{t,target,projected:Math.abs(b.y-a.y)>1e-9};}
function isometryTransform(o,stack){
 const geo=id=>{const r=resolve(id,stack);if(!r||!r.geo)throw Error('Choose a geodesic');return r.geo;},point=id=>{const r=resolve(id,stack);if(!r||!r.point)throw Error('Choose a point');return r.point;},iso=id=>{const r=resolve(id,stack);if(!r||!r.transform)throw Error('Choose an isometry');return r.transform;};
 switch(o.mode){
  case'reflect':return ISO.reflection(geo(o.parents[0]));
  case'rotate':return ISO.rotation(point(o.parents[0]),o.parents.length>=3?rotationAngleFromPoints(point(o.parents[0]),point(o.parents[1]),point(o.parents[2])):val(o.angle));
  case'translate':return ISO.translation(geo(o.parents[0]),o.parents.length>=3?signedAxisDistance(geo(o.parents[0]),point(o.parents[1]),point(o.parents[2])):val(o.distance));
  case'glide':return ISO.glide(geo(o.parents[0]),o.parents.length>=3?signedAxisDistance(geo(o.parents[0]),point(o.parents[1]),point(o.parents[2])):val(o.distance));
  case'parabolic':{const xi=point(o.parents[0]);if(Math.abs(H.abs(xi)-1)>1e-6)throw Error('A parabolic isometry needs an ideal point');return ISO.parabolic(xi,o.parents.length>=3?parabolicMapData(xi,point(o.parents[1]),point(o.parents[2])).t:val(o.t));}
  case'pair':return ISO.pairMap(...o.parents.map(point),!!o.reflected);
  case'compose':{let t=ISO.identity();for(const id of o.components||[])t=ISO.compose(iso(id),t);return t;}
  case'inverse':return ISO.inverse(iso(o.parents[0]));
  case'matrix':if(o.matrixChart==='disk'){const re=o.matrix.map(row=>row.map(val)),im=(o.matrixImag||[[0,0],[0,0]]).map(row=>row.map(val));return ISO.fromDiskMatrix(H.C(re[0][0],im[0][0]),H.C(re[0][1],im[0][1]),!!o.reflected);}return ISO.fromUhpMatrix(o.matrix.map(row=>row.map(val)),!!o.reflected);
  default:throw Error('Unknown isometry definition');
 }
}
function gridResolve(o){const r=resolve(o.parents[0]),n=Math.floor(objectNumber(o.n)),k=Math.floor(objectNumber(o.k));if(o.mode==='polar')return GRID.polar(r.point,val(o.space),Math.max(1,n),Math.max(2,k),val(o.start));if(o.mode==='fermi'){const base=o.parents[1]?H.pointToGeodesic(resolve(o.parents[1]).point,r.geo).foot:null;return GRID.fermi(r.geo,val(o.space),Math.max(0,n),val(o.second),Math.max(0,k),base);}const xi=r.point;if(Math.abs(H.abs(xi)-1)>1e-6)throw Error('Horocyclic grid needs an ideal point');const base=o.parents[1]?resolve(o.parents[1]).point:H.C();return GRID.horocyclic(xi,val(o.space),Math.max(0,n),val(o.second),Math.max(0,k),base);}
function gridItemSamples(item,n=64){if(item.kind==='geodesic')return H.sampleGeodesic(item.geo,n);if(item.kind==='circle')return H.sampleCircle(item.euclidean.center,item.euclidean.radius,n);if(item.kind==='hypercycle')return H.sampleCircle(item.circle.c,item.circle.r,n);return H.sampleCircle(item.horocycle.center,item.horocycle.radius,n);}
function gridOptions(mode){const positive=(text,name)=>{const e=H.parseExpr(text),v=val(e);if(!(v>0&&Number.isFinite(v)))throw Error(name+' must be positive');return e;},n=H.parseExpr($('gridN').value),k=H.parseExpr($('gridK').value);return{space:positive($('gridSpace').value,'Spacing'),second:positive($('gridSecond').value,'Second spacing'),n,k,start:parseAngleExpr($('gridStart').value||'0'),axisMain:$('gridAxisMain').checked};}
function addCoordinateGrid(mode,parents,before=snapshot()){const o=newObject('coordinateGrid',{mode,parents,...gridOptions(mode),style:'construction',label:(mode==='polar'?'Polar':mode==='fermi'?'Fermi':'Horocyclic')+' grid'});selected=new Set([o.id]);steps=[];commit(before);message(o.label+' placed; edit spacing and counts in Selection.');return o;}
function coordinateGridInspector(root,o){const title=document.createElement('h3');title.textContent='Coordinate grid';root.appendChild(title);const select=document.createElement('select');for(const mode of['polar','fermi','horocyclic']){const op=document.createElement('option');op.value=mode;op.textContent=mode;select.appendChild(op);}select.value=o.mode;select.onchange=()=>{const b=snapshot();o.mode=select.value;o.parents=o.parents.slice(0,1);commit(b);};root.appendChild(select);exactField(root,o.mode==='polar'?'Radius step r':'Offset step h',o.space,v=>{const b=snapshot();o.space=v;commit(b);});if(o.mode!=='polar')exactField(root,o.mode==='fermi'?'Axis spacing s':'Horocycle spacing s',o.second,v=>{const b=snapshot();o.second=v;commit(b);});if(o.mode==='polar')angleField(root,'Starting angle',o.start,v=>{const b=snapshot();o.start=v;commit(b);});exactField(root,o.mode==='polar'?'Number of circles n':'Offsets on each side n',o.n,v=>{const b=snapshot();o.n=v;commit(b);});exactField(root,o.mode==='polar'?'Geodesics k':'Cross-geodesics on each side m',o.k,v=>{const b=snapshot();o.k=v;commit(b);});const row=document.createElement('label');const box=document.createElement('input');box.type='checkbox';box.checked=!!o.axisMain;box.onchange=()=>{const b=snapshot();o.axisMain=box.checked;commit(b);};row.append(box,document.createTextNode(o.mode==='fermi'?' draw axis in main style':' draw base curve in main style'));root.appendChild(row);}
// Named exact parameters, live dependency updates, animation and frame archives.
function parameterByName(name){return(state.parameters||[]).find(p=>p.name===name);}
function parameterValues(){const out={},params=state.parameters||[],visiting=new Set();function one(name){if(Object.prototype.hasOwnProperty.call(out,name))return out[name];const p=params.find(x=>x.name===name);if(!p)throw Error('Unknown parameter '+name);if(visiting.has(name))throw Error('Parameter cycle at '+name);visiting.add(name);const value=H.evalExpr(p.value,Object.fromEntries(params.filter(x=>x.name!==name).map(x=>[x.name,one(x.name)])));visiting.delete(name);if(!Number.isFinite(value))throw Error('Parameter '+name+' is not finite');out[name]=value;return value;}for(const p of params)one(p.name);return out;}
function objectParameters(o){const out=new Set();function visit(x){if(!x||typeof x!=='object')return;if(x.k==='param'){out.add(x.name);return;}for(const[key,value]of Object.entries(x)){if(['solution','solutions','staticResult','staticGeo','staticPoint'].includes(key))continue;visit(value);}}visit(o);return out;}
function setParameterValue(p,value){p.value=typeof value==='number'?numberExpr(value):value;invalidateParameters([p.name]);syncParameterControls(p.name);}
function invalidateParameters(names){const wanted=new Set(names),invalid=new Set();for(const o of state.objects){const refs=objectParameters(o);if(names.some(n=>refs.has(n)))invalid.add(o.id);}
 if(state.styles&&names.some(n=>objectParameters(state.styles.styles.measurement||{}).has(n)))for(const o of state.objects)if(o.type==='measure')invalid.add(o.id);
 for(const id of[...invalid]){const o=objectById(id);if(o&&o.type==='gtri')gtriReconcile(o);}
 let changed=true;while(changed){changed=false;for(const o of state.objects)if(!invalid.has(o.id)&&(o.parents.some(id=>invalid.has(id))||(o.components||[]).some(id=>invalid.has(id))||(o.groupId&&invalid.has(o.groupId)))){invalid.add(o.id);changed=true;}}
 for(const id of invalid)renderCache.delete(id);preserveRenderCache=true;refreshMeasurements();schedule();return invalid;}
function syncParameterControls(name){const p=parameterByName(name);if(!p)return;const i=(state.parameters||[]).indexOf(p),slider=$('paramSlider'+i);if(slider)slider.value=String(parameterValues()[name]);const value=$('paramValue'+i);if(value&&document.activeElement!==value)value.value=H.pretty(p.value);}
function renameParameterReferences(oldName,newName){function visit(x){if(!x||typeof x!=='object')return;if(x.k==='param'&&x.name===oldName)x.name=newName;for(const[key,value]of Object.entries(x)){if(['solution','solutions','staticResult','staticGeo','staticPoint'].includes(key))continue;visit(value);}}for(const o of state.objects)visit(o);if(state.styles)visit(state.styles.styles);for(const p of state.parameters)visit(p.value);}
function validParameterName(name){return/^[\p{L}_][\p{L}\p{N}_]*$/u.test(name)&&!['pi','e','sqrt','abs','exp','ln','log','sinh','cosh','tanh','asinh','acosh','atanh'].includes(name.toLowerCase());}
function addParameter(){const before=snapshot(),used=new Set((state.parameters||[]).map(p=>p.name));let i=1,name='t';while(used.has(name))name='t'+i++;state.parameters.push({name,value:numberExpr(0),min:0,max:1,step:.01,unit:'length',mode:'bounce',speed:1});commit(before);renderParameters();}
function editParameter(name,key,text){const p=parameterByName(name);if(!p)return;const before=snapshot();try{
 if(key==='name'){const next=text.trim();if(!validParameterName(next))throw Error('Use a parameter name made of letters, digits or _, not pi or a function name.');if(next!==name&&parameterByName(next))throw Error('That parameter name is already in use.');renameParameterReferences(name,next);p.name=next;}
 else if(['min','max','step','speed'].includes(key)){const value=val(H.parseExpr(text));if(!Number.isFinite(value)||key==='step'&&value<=0||key==='speed'&&value<=0)throw Error(key+' must be a positive finite number');p[key]=value;if(p.min>=p.max)throw Error('min must be less than max');}
 else if(key==='value'){p.value=H.parseExpr(text);parameterValues();}
 else if(key==='unit'||key==='mode')p[key]=text;
 commit(before);renderCache.clear();renderParameters();schedule();
 }catch(e){restore(before);renderParameters();message(e.message,true);}}
function removeParameter(name){const before=snapshot();stopParameter(name,false);state.parameters=state.parameters.filter(p=>p.name!==name);commit(before);renderParameters();}
function renderParameters(){const host=$('parameters');if(!host)return;host.replaceChildren();for(const[i,p]of(state.parameters||[]).entries()){
 const card=document.createElement('div');card.className='parameter-card';card.dataset.parameter=p.name;
 const grid=document.createElement('div');grid.className='parameter-grid';
 const name=document.createElement('input');name.id='paramName'+i;name.className='param-name';name.value=p.name;name.setAttribute('aria-label','Parameter name');name.onchange=()=>editParameter(p.name,'name',name.value);
 const value=document.createElement('input');value.id='paramValue'+i;value.value=H.pretty(p.value);value.title='Exact value expression';value.setAttribute('aria-label','Value of '+p.name);value.onchange=()=>editParameter(p.name,'value',value.value);
 const min=document.createElement('input');min.id='paramMin'+i;min.value=p.min;min.title='Minimum';min.setAttribute('aria-label','Minimum of '+p.name);min.onchange=()=>editParameter(p.name,'min',min.value);
 const max=document.createElement('input');max.id='paramMax'+i;max.value=p.max;max.title='Maximum';max.setAttribute('aria-label','Maximum of '+p.name);max.onchange=()=>editParameter(p.name,'max',max.value);
 const step=document.createElement('input');step.id='paramStep'+i;step.value=p.step;step.title='Slider step';step.setAttribute('aria-label','Step of '+p.name);step.onchange=()=>editParameter(p.name,'step',step.value);
 const unit=document.createElement('select');unit.id='paramUnit'+i;unit.setAttribute('aria-label','Unit of '+p.name);for(const u of['length','angle','number']){const op=document.createElement('option');op.value=u;op.textContent=u;unit.appendChild(op);}unit.value=p.unit||'number';unit.onchange=()=>editParameter(p.name,'unit',unit.value);
 grid.append(name,value,min,max,step,unit);card.appendChild(grid);
 const slider=document.createElement('input');slider.type='range';slider.id='paramSlider'+i;slider.min=p.min;slider.max=p.max;slider.step=p.step;slider.value=parameterValues()[p.name];slider.setAttribute('aria-label','Slider for '+p.name);let before=null;slider.onpointerdown=()=>{stopParameter(p.name,false);before=snapshot();};slider.oninput=()=>{if(before===null)before=snapshot();p.value=numberExpr(Number(slider.value));invalidateParameters([p.name]);syncParameterControls(p.name);};slider.onchange=()=>{if(before!==null){commit(before);before=null;}syncParameterControls(p.name);};card.appendChild(slider);
 const actions=document.createElement('div');actions.className='parameter-actions';const play=document.createElement('button');play.type='button';play.id='paramPlay'+i;play.textContent=parameterAnimations.has(p.name)?'⏸':'▶';play.title='Play/pause animation';play.onclick=()=>parameterAnimations.has(p.name)?stopParameter(p.name):playParameter(p.name);
 const mode=document.createElement('select');mode.id='paramMode'+i;mode.setAttribute('aria-label','Animation mode');for(const m of['bounce','loop']){const op=document.createElement('option');op.value=m;op.textContent=m;mode.appendChild(op);}mode.value=p.mode||'bounce';mode.onchange=()=>editParameter(p.name,'mode',mode.value);
 const speed=document.createElement('input');speed.id='paramSpeed'+i;speed.className='param-speed';speed.type='number';speed.min='0.01';speed.step='any';speed.value=p.speed||1;speed.title='Units per second';speed.setAttribute('aria-label','Speed of '+p.name);speed.onchange=()=>editParameter(p.name,'speed',speed.value);
 const del=document.createElement('button');del.type='button';del.textContent='×';del.title='Delete parameter';del.setAttribute('aria-label','Delete '+p.name);del.onclick=()=>removeParameter(p.name);actions.append(play,mode,speed,del);card.appendChild(actions);host.appendChild(card);
 }const form=$('frameParameter');if(form){const selected=form.value;form.replaceChildren();for(const p of state.parameters||[]){const op=document.createElement('option');op.value=p.name;op.textContent=p.name;form.appendChild(op);}if(parameterByName(selected))form.value=selected;form.disabled=!state.parameters.length;$('framesBtn').disabled=!state.parameters.length;}}
const parameterAnimations=new Map();let parameterAnimationId=0;
function playParameter(name){const p=parameterByName(name);if(!p)return;if(parameterAnimations.has(name)){stopParameter(name);return;}parameterAnimations.set(name,{before:snapshot(),direction:1,last:performance.now()});if(!parameterAnimationId)parameterAnimationId=requestAnimationFrame(stepParameterAnimations);renderParameters();}
function stepParameterAnimations(now){parameterAnimationId=0;for(const[name,a]of parameterAnimations){const p=parameterByName(name);if(!p){parameterAnimations.delete(name);continue;}const dt=Math.min(.1,Math.max(0,(now-a.last)/1000));a.last=now;let value=parameterValues()[name]+a.direction*(p.speed||1)*dt;if(p.mode==='loop'&&value>p.max)value=p.min+(value-p.max)%(p.max-p.min);else if(p.mode==='loop'&&value<p.min)value=p.max-(p.min-value)%(p.max-p.min);else{if(value>=p.max){value=p.max;a.direction=-1;}else if(value<=p.min){value=p.min;a.direction=1;}}p.value=numberExpr(value);invalidateParameters([name]);syncParameterControls(name);}if(parameterAnimations.size)parameterAnimationId=requestAnimationFrame(stepParameterAnimations);}
function stopParameterAnimationLoop(){if(parameterAnimationId)cancelAnimationFrame(parameterAnimationId);parameterAnimationId=0;}
function stopParameter(name,record=true){const a=parameterAnimations.get(name);if(!a)return false;parameterAnimations.delete(name);stopParameterAnimationLoop();if(parameterAnimations.size)parameterAnimationId=requestAnimationFrame(stepParameterAnimations);if(record)commit(a.before);return true;}
function stopAllParameters(record=false){for(const name of[...parameterAnimations.keys()])stopParameter(name,record);stopParameterAnimationLoop();}
const encoder=new TextEncoder();
function crc32(bytes){let crc=0xffffffff;for(const byte of bytes){crc^=byte;for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return(crc^0xffffffff)>>>0;}
function zipUint32(value){const a=new Uint8Array(4);new DataView(a.buffer).setUint32(0,value>>>0,true);return a;}
function zipUint16(value){const a=new Uint8Array(2);new DataView(a.buffer).setUint16(0,value,true);return a;}
function concatBytes(chunks){const out=new Uint8Array(chunks.reduce((n,a)=>n+a.length,0));let at=0;for(const chunk of chunks){out.set(chunk,at);at+=chunk.length;}return out;}
function zipFiles(input){const files=input.map(file=>({...file,name:encoder.encode(file.name),data:typeof file.data==='string'?encoder.encode(file.data):file.data})),locals=[],centrals=[];let offset=0;
 for(const file of files){const name=file.name,data=file.data,crc=crc32(data),local=concatBytes([zipUint32(0x04034b50),zipUint16(20),zipUint16(0),zipUint16(0),zipUint16(0),zipUint16(0),zipUint32(crc),zipUint32(data.length),zipUint32(data.length),zipUint16(name.length),zipUint16(0),name,data]);locals.push(local);
 const central=concatBytes([zipUint32(0x02014b50),zipUint16(20),zipUint16(20),zipUint16(0),zipUint16(0),zipUint16(0),zipUint16(0),zipUint32(crc),zipUint32(data.length),zipUint32(data.length),zipUint16(name.length),zipUint16(0),zipUint16(0),zipUint16(0),zipUint16(0),zipUint32(0),zipUint32(offset),name]);centrals.push(central);offset+=local.length;}
 const centralSize=centrals.reduce((n,a)=>n+a.length,0),end=concatBytes([zipUint32(0x06054b50),zipUint16(0),zipUint16(0),zipUint16(files.length),zipUint16(files.length),zipUint32(centralSize),zipUint32(offset),zipUint16(0)]);return new Blob([...locals,...centrals,end],{type:'application/zip'});}
function openFramesDialog(){if(!state.parameters.length){message('Add a parameter first.',true);return;}$('framesDialog').showModal();}
async function exportAnimationFrames(name,count,format){const p=parameterByName(name);if(!p)throw Error('Choose a parameter');count=Math.max(2,Math.min(120,Math.floor(Number(count)||0)));stopParameter(name,false);const original=p.value,files=[];
 try{for(let i=0;i<count;i++){p.value=numberExpr(p.min+(p.max-p.min)*i/(count-1));renderCache.clear();render();const tag=String(i).padStart(3,'0');if(format==='svg')files.push({name:`frame-${tag}.svg`,data:exportSVG()});else files.push({name:`frame-${tag}.tex`,data:makeTikZSources({output:'picture',macros:'inline',size:'natural',boundary:exportPrefs.boundary,margin:exportPrefs.margin}).tex});}
 if(format==='tikz')files.push({name:'beamer.tex',data:'\\documentclass{beamer}\n\\usepackage{tikz,amsmath,pgffor}\n'+latexExtra(currentLatex(),'preamble')+latexExtra(currentLatex(),'macros')+'\\begin{document}\n\\foreach \\i in {'+Array.from({length:count},(_,i)=>String(i).padStart(3,'0')).join(',')+'}{\\begin{frame}\\input{frame-\\i.tex}\\end{frame}}\n\\end{document}\n'});
 }finally{p.value=original;renderCache.clear();render();}
 return{files,blob:zipFiles(files),count:format==='tikz'?count+1:count};}
