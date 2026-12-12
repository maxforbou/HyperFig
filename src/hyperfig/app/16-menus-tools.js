function showTab(name,focus=false){if(!TAB_IDS.includes(name))name='layers';activeTab=name;for(const t of document.querySelectorAll('[data-tab]')){const on=t.dataset.tab===name;t.setAttribute('aria-selected',on?'true':'false');t.tabIndex=on?0:-1;if(on&&focus)t.focus();}for(const panel of document.querySelectorAll('[data-panel]')){const on=panel.dataset.panel===name;panel.classList.toggle('active',on);panel.hidden=!on;}schedule();}
function initTabs(){const strip=document.querySelector('[data-tabstrip]');strip.addEventListener('click',e=>{const tab=e.target.closest('[data-tab]');if(tab)showTab(tab.dataset.tab,true);});strip.addEventListener('keydown',e=>{const i=TAB_IDS.indexOf(activeTab);let next=null;if(e.key==='ArrowRight')next=(i+1)%TAB_IDS.length;else if(e.key==='ArrowLeft')next=(i-1+TAB_IDS.length)%TAB_IDS.length;else if(e.key==='Home')next=0;else if(e.key==='End')next=TAB_IDS.length-1;if(next!==null){e.preventDefault();showTab(TAB_IDS[next],true);}});showTab(activeTab);}
function setModel(model){finishNudgeBurst();if(!['disk','klein','halfplane','band'].includes(model)||state.view.model===model)return;state.view.model=model;syncUI();fitView();passiveMessage(model==='disk'?'Poincaré disk':model==='klein'?'Klein (projective) model':model==='band'?'Band model':'Upper half-plane');}
function syncHeader(){const ml=$('modelLabel');if(ml)ml.textContent=state.view.model==='disk'?'Disk':state.view.model==='klein'?'Klein':state.view.model==='band'?'Band':'Half-plane';const name=state.name||'Untitled',input=$('sceneName');if(input&&document.activeElement!==input)input.value=name;const dot=$('dirtyDot');if(dot)dot.hidden=!state.dirty;document.title=(state.dirty?'● ':'')+name+' — HyperFig';window.onbeforeunload=state.dirty?warnUnsavedFile:null;const theme=$('themeBtn');if(theme)theme.setAttribute('aria-pressed',state.theme==='dark'?'true':'false');for(const b of document.querySelectorAll('[data-model]'))b.setAttribute('aria-pressed',b.dataset.model===state.view.model?'true':'false');if($('undoBtn'))$('undoBtn').disabled=!history.length&&!nudgeBurst;if($('redoBtn'))$('redoBtn').disabled=!future.length;}
function openDocs(anchor=''){window.open('docs.html'+(anchor?'#'+anchor:''),'_blank','noopener');}
function closeMenus(focusButton=false){for(const btn of document.querySelectorAll('[data-menu]')){const list=document.getElementById('menuList-'+btn.dataset.menu);if(!list)continue;const wasOpen=btn.getAttribute('aria-expanded')==='true';list.hidden=true;btn.setAttribute('aria-expanded','false');if(focusButton&&wasOpen)btn.focus();}}
function openMenu(name,focusFirst=true){closeMenus();syncStackingControls();const btn=document.getElementById('menuBtn-'+name),list=document.getElementById('menuList-'+name);if(!btn||!list)return;list.hidden=false;btn.setAttribute('aria-expanded','true');const rect=btn.getBoundingClientRect();list.style.left=Math.max(4,Math.min(innerWidth-list.offsetWidth-4,rect.left))+'px';list.style.top=Math.max(4,Math.min(innerHeight-list.offsetHeight-4,rect.bottom+3))+'px';if(focusFirst){const first=menuFocusables(list)[0];if(first)first.focus();}}
function menuFocusables(list){return[...list.querySelectorAll('[role=menuitem]')].filter(item=>!item.disabled);}
function initMenus(){let openTimer=0,closeTimer=0;
 for(const btn of document.querySelectorAll('[data-menu]')){const list=document.getElementById('menuList-'+btn.dataset.menu);document.body.appendChild(list);btn.onclick=e=>{e.stopPropagation();if(btn.getAttribute('aria-expanded')==='true')closeMenus();else openMenu(btn.dataset.menu,false);};btn.addEventListener('keydown',e=>{if(e.key==='ArrowDown'){e.preventDefault();openMenu(btn.dataset.menu,true);}else if(e.key==='ArrowUp'){e.preventDefault();openMenu(btn.dataset.menu,true);const items=menuFocusables(list);items[items.length-1].focus();}});list.addEventListener('keydown',e=>{const items=menuFocusables(list),i=items.indexOf(document.activeElement);if(e.key==='Escape'){e.preventDefault();closeMenus(true);}else if(e.key==='Tab'){closeMenus();}else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const d=e.key==='ArrowDown'?1:-1;items[(i+d+items.length)%items.length].focus();}else if(e.key==='Home'){e.preventDefault();items[0].focus();}else if(e.key==='End'){e.preventDefault();items.at(-1).focus();}else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();const names=['file','edit','export','help'],n=(names.indexOf(btn.dataset.menu)+(e.key==='ArrowRight'?1:-1)+names.length)%names.length;openMenu(names[n],true);}});list.addEventListener('click',e=>{if(e.target.closest('[role=menuitem]'))setTimeout(()=>closeMenus(),0);});
 }
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('.menu,[role="menu"]'))closeMenus();});document.addEventListener('click',e=>{if(!e.target.closest('.menu,[role="menu"]'))closeMenus();});document.querySelector('header').addEventListener('scroll',()=>closeMenus());window.addEventListener('resize',()=>closeMenus());}
function tooltipMarkup(name,key,description){return`<b>${shortcutText(name)}</b>${key?`<kbd>${shortcutText(key)}</kbd>`:''}${description?`<span> — ${shortcutText(description)}</span>`:''}`;}
function initHeaderTools(){const tip=$('toolTip');let anchor=null,timer=0;
 const target=el=>el&&el.closest?el.closest('#tools .tool, header button, header .brand, #side [title], #toolStrip [title], [data-tip]'):null;
 const textOf=el=>{const saved=el.dataset.nativeTitle;if(saved===undefined&&el.hasAttribute('title')){el.dataset.nativeTitle=el.getAttribute('title');el.removeAttribute('title');}return el.dataset.toolName||el.dataset.tip||el.dataset.nativeTitle||el.textContent.trim();};
 const show=el=>{if(!el)return;clearTimeout(timer);anchor=el;const name=textOf(el),key=el.dataset.tool?SHORTCUTS[el.dataset.tool]:el.dataset.shortcut,description=el.dataset.tool?HINTS[el.dataset.tool]:el.dataset.description;tip.innerHTML=tooltipMarkup(name,key,description);tip.style.display='block';tip.style.maxWidth='260px';
  const r=el.getBoundingClientRect(),tools=el.closest('#tools'),header=el.closest('header'),side=el.closest('#side');let left,top;
  if(tools){const edge=$('tools').getBoundingClientRect();tip.style.maxWidth=Math.max(120,Math.min(260,innerWidth-edge.right-16))+'px';left=edge.right+8;top=r.top;}
  else if(side){left=side.getBoundingClientRect().left-tip.offsetWidth-8;top=r.top;}
  else{left=r.left+r.width/2-tip.offsetWidth/2;top=header?r.bottom+6:r.bottom+6;}
  left=Math.max(4,Math.min(innerWidth-tip.offsetWidth-4,left));top=Math.max(4,Math.min(innerHeight-tip.offsetHeight-4,top));tip.style.left=left+'px';tip.style.top=top+'px';el.setAttribute('aria-describedby','toolTip');};
 const hide=()=>{clearTimeout(timer);if(anchor)anchor.removeAttribute('aria-describedby');anchor=null;tip.style.display='none';};
 const queue=el=>{clearTimeout(timer);if(!el){hide();return;}if(anchor&&tip.style.display==='block')show(el);else timer=setTimeout(()=>show(el),400);};
 document.addEventListener('pointerover',e=>{const t=target(e.target);if(t&&t!==anchor)queue(t);});document.addEventListener('pointerout',e=>{const t=target(e.target);if(t&&!target(e.relatedTarget))hide();});document.addEventListener('focusin',e=>{const t=target(e.target);if(t)show(t);});document.addEventListener('focusout',e=>{if(target(e.target))hide();});document.addEventListener('keydown',e=>{if(e.key==='Escape')hide();});document.addEventListener('pointerdown',hide);window.addEventListener('blur',hide);$('tools').addEventListener('scroll',hide);window.addEventListener('resize',hide);}
const POLYGON_MODE_KEY='hyperfig.polygonMode';
let polygonMode='vertices';
try{const stored=localStorage.getItem(POLYGON_MODE_KEY),legacy=['hyperfig.tool','hyperfig.currentTool'].some(key=>localStorage.getItem(key)==='regularPolygon');if(stored==='regular'||stored==='vertices')polygonMode=stored;if(legacy||new URLSearchParams(location.search).get('tool')==='regularPolygon'||location.hash==='#tool=regularPolygon')polygonMode='regular';}catch(e){}
function usingRegularPolygonTool(){return tool==='regularPolygon'||tool==='polygon'&&polygonMode==='regular';}
function syncPolygonModeControls(){const regular=usingRegularPolygonTool();for(const[mode,id]of[['vertices','polygonVerticesMode'],['regular','polygonRegularMode']]){const b=$(id);if(!b)continue;const on=(polygonMode===mode);b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));}const options=$('regularPolygonToolOptions');if(options)options.hidden=!regular;syncPlacementControls();}
function setPolygonMode(mode){if(!['vertices','regular'].includes(mode))return;const changed=polygonMode!==mode;if(changed&&tool==='polygon'){cancelPolygon();cancelRegularPolygon(false);}polygonMode=mode;try{localStorage.setItem(POLYGON_MODE_KEY,mode);}catch(e){}syncPolygonModeControls();if(tool==='polygon')toolInstruction(nextToolInstruction());schedule();}
let regularPolygonSession=null;
function regularPolygonSpec(){
 const n=Number($('regularPolygonSides').value),mode=$('regularPolygonMode').value==='angle'?'angle':'vertex';
 if(!Number.isInteger(n)||n<3)throw Error('Sides must be an integer at least 3.');
 if(mode==='vertex')return{n,mode};
 let theta;try{theta=val(parseAngleExpr($('regularPolygonAngle').value));}catch(e){throw Error('Enter a valid interior angle.');}
 H.regularPolygonCircumradius(n,theta);return{n,mode,theta};
}
function regularPolygonOptionsChanged(){
 const angle=$('regularPolygonMode').value==='angle';$('regularPolygonAngleFields').hidden=!angle;
 if(!usingRegularPolygonTool())return;
 try{regularPolygonSpec();toolInstruction(nextToolInstruction());}catch(e){toolInstruction(e.message,true);}schedule();
}
function regularPolygonDirection(ev,z){
 const disabled=ev&&(ev.altKey||ev.shiftKey),id=disabled?null:(targetId(ev)||pickAtScreenPoint(pointerPos(ev))),o=objectById(id),r=o&&resolve(id),picked=disabled?null:objectById(pickAtScreenPoint(pointerPos(ev)));
 if(picked?.type==='point')return resolve(picked.id)?.point;if(r?.point&&o.type==='point')return r.point;return snapPoint(z,null,disabled).z;
}
function regularPolygonPointsAtCentre(spec,z){return spec.mode==='angle'?H.regularPolygonFromAngle(spec.n,spec.theta,z,H.mobiusPlus(z,H.C(.5,0))):H.regularPolygonFromVertex(spec.n,z,H.mobiusPlus(z,H.C(Math.tanh(1/2),0)));}
function regularPolygonObject(points,firstId=null){
 const parents=points.map((z,i)=>i===0&&firstId?firstId:newObject('point',{x:numberExpr(z.x),y:numberExpr(z.y),ideal:Math.abs(H.abs(z)-1)<1e-7,parents:[]}).id),polygon=newObject('polygon',{parents,regular:true,n:points.length}),resolved=resolve(polygon.id);
 if(!resolved||resolved.kind!=='polygon'||resolved.points.some(z=>!z||![z.x,z.y].every(Number.isFinite)))throw Error('The regular polygon could not be created.');return polygon;
}
function placeRegularPolygonAtCentre(z=H.C()){
 const spec=regularPolygonSpec(),before=snapshot();try{newObject('point',{x:numberExpr(z.x),y:numberExpr(z.y),parents:[]});const polygon=regularPolygonObject(regularPolygonPointsAtCentre(spec,z));selected=new Set([polygon.id]);steps=[];regularPolygonSession=null;commit(before);message('Regular polygon placed at centre.');return polygon;}catch(e){restore(before);throw e;}
}
function regularPolygonClick(ev,z){
 let spec;try{spec=regularPolygonSpec();}catch(e){message(e.message,true);schedule();return;}
 if(!steps.length){
  const before=snapshot();try{const centreId=ensurePoint(ev,z,false),centre=resolve(centreId)?.point;if(!centre||H.abs(centre)>=1-1e-9)throw Error('Choose a finite centre.');regularPolygonSession={before,centreId};steps=[centreId];toolInstruction(nextToolInstruction());}catch(e){regularPolygonSession=null;restore(before);steps=[];message(e.message,true);}schedule();return;
 }
 const session=regularPolygonSession;if(!session||steps[0]!==session.centreId){steps=[];regularPolygonSession=null;message('Click the centre again.',true);schedule();return;}
 try{
  const centre=resolve(session.centreId)?.point;if(!centre)throw Error('Choose a finite centre.');let points,firstId=null;
  if(spec.mode==='vertex'){firstId=ensurePoint(ev,z,false);const first=resolve(firstId)?.point;points=H.regularPolygonFromVertex(spec.n,centre,first,objectById(firstId)?.ideal);}
  else points=H.regularPolygonFromAngle(spec.n,spec.theta,centre,regularPolygonDirection(ev,z));
  const polygon=regularPolygonObject(points,firstId);selected=new Set([polygon.id]);steps=[];regularPolygonSession=null;commit(session.before);message('Regular polygon created.');
 }catch(e){restore(session.before);regularPolygonSession=null;steps=[];selected.clear();message(e.message,true);}
 snapPreview=null;snapAttachments=[];hoverCandidate=null;schedule();
}
function cancelRegularPolygon(notify=true){
 const session=regularPolygonSession;regularPolygonSession=null;if(session)restore(session.before);else{steps=[];renderCache.clear();}selected.clear();if(notify)message('Regular polygon cancelled.');schedule();
}
const PLACE_CENTRE_BUTTONS={polygon:['polygon','regularPolygonPlaceCentre'],tessellation:['tessellation','tessPlaceCentre'],triangleTiling:['triangleTiling','triPlaceCentre'],fundamental:['fundamental','domainPlaceCentre'],coordinateGrid:['coordinateGrid','gridPlaceCentre']};
function shapePlacementEnabled(which=tool){
 if(which==='regularPolygon'||which==='polygon'&&polygonMode==='regular')return true;
 if(which==='tessellation'||which==='triangleTiling')return true;
 if(which==='coordinateGrid')return $('gridMode')?.value==='polar';
 if(which==='fundamental'){const preset=$('domainPreset')?.value;return['known','triangleSurface','pq','pqr'].includes(preset);}
 return false;
}
function syncPlacementControls(){for(const[which,id]of Object.values(PLACE_CENTRE_BUTTONS)){const b=$(id);if(b)b.hidden=!shapePlacementEnabled(which);}}
function shapeSpec(z,ev){
 if(usingRegularPolygonTool())return{special:'regularPolygon'};
 if(tool==='tessellation'){const p=tilingInputExpr('tessP'),q=tilingInputExpr('tessQ'),layers=tilingInputExpr('tessLayers');return{type:'tessellation',props:{parents:[],p,q,layers},message:()=>tesselationMessage(p,q,layers)};}
 if(tool==='triangleTiling'){const[p,q,r]=[$('triP').value,$('triQ').value,$('triR').value].map(x=>H.parseExpr(x)),layers=H.parseExpr($('triLayers').value);return{type:'triangleTiling',props:{parents:[],p,q,r,layers,colouring:$('triColour').value,draw:$('triDraw').value,shadeABC:$('triSwap').checked},message:o=>{const t=resolve(o.id).tiling;return t.triangles.length.toLocaleString()+' triangles · '+t.polygons.length.toLocaleString()+' r-polygons.';}};}
 if(tool==='coordinateGrid'){const parent=ev?ensurePoint(ev,z):newObject('point',{x:numberExpr(z.x),y:numberExpr(z.y)}).id;return{special:'coordinateGrid',parent};}
 if(tool==='fundamental'){
  const opts=domainOptionValues();return{type:'fundamental',props:{parents:[],preset:opts.preset,kind:opts.kind,layers:opts.layers,sideLabels:opts.labels,sideNumbers:domainSourceSideNumbers(opts),genus:opts.genus,regularPreset:opts.regularPreset,triangleFamily:opts.triangleFamily||null,triangleId:opts.triangleId,triangleCentre:opts.triangleCentre,arrowClass:opts.arrowClass,orientation:opts.orientation,p:opts.p,q:opts.q,r:opts.r,generators:opts.saved,style:'construction'},message:o=>resolve(o.id).validation?.text||'Domain placed.'};
 }
 return null;
}
function tesselationMessage(p,q,layers){const t=H.regularTiling(tilingInputNumber('tessP'),tilingInputNumber('tessQ'),tilingInputNumber('tessLayers'));return t.polygons.length.toLocaleString()+' polygons in '+tilingInputNumber('tessLayers')+' vertex-corona layers.';}
function makeShapeAtCentre(z=H.C(),ev=null){
 if(!shapePlacementEnabled())return null;
 try{const before=snapshot(),spec=shapeSpec(z,ev);if(!spec)return null;
  if(spec.special==='coordinateGrid')return addCoordinateGrid('polar',[spec.parent],before);
  if(spec.special==='regularPolygon')return placeRegularPolygonAtCentre(z);
  const made=addObject(spec.type,spec.props);if(made){steps=[];message(typeof spec.message==='function'?spec.message(made):'Placed at centre.');}return made;
 }catch(e){message(e.message,true);return null;}
}
function previewShapeAtCentre(){
 if(!shapePlacementEnabled())return null;
 if(usingRegularPolygonTool())try{const spec=regularPolygonSpec(),points=spec.mode==='angle'?H.regularPolygonFromAngle(spec.n,spec.theta,H.C(),H.C(.5,0)):H.regularPolygonFromVertex(spec.n,H.C(),H.C(Math.tanh(1/2),0));return{object:{type:'polygon'},result:{kind:'polygon',points,centre:H.C()}};}catch(e){return null;}
 const savedState=state,previousCache=renderCache;
 try{
  state={...savedState,objects:[...savedState.objects]};
  let o;
  if(tool==='coordinateGrid'){
   const parentId='__placement_centre__';
   state.objects.push({id:parentId,type:'point',label:'',visible:false,layer:state.activeLayer,style:'main',parents:[],x:H.Num(0),y:H.Num(0)});
   o={id:'__placement_grid__',type:'coordinateGrid',label:'Polar grid',mode:'polar',parents:[parentId],...gridOptions('polar'),style:'construction'};
  }else{
   const spec=shapeSpec(H.C(),null);if(!spec?.type)return null;
   o={id:'__placement_shape__',type:spec.type,label:'',visible:true,layer:state.activeLayer,style:'main',parents:[],...spec.props};
  }
  state.objects.push(o);return{object:o,result:resolve(o.id)};
 }catch(e){return null;}finally{state=savedState;renderCache=previousCache;}
}
function drawConstructionGhost(over){
 if(!lastPointer||!steps.length||!['geodesic','segment','ray','circle','hypercycle','bisector','angleBisector'].includes(tool))return;
 const z=snapPreview?.point||fromScreen(lastPointer),point=resolve(steps[0])?.point,ghost=(points,name)=>{if(!points)return;const d=pathD(points,false,state.view.model==='klein');if(d)el('path',{d,fill:'none',stroke:'var(--selection)','stroke-width':1.6,'stroke-dasharray':'5 4','data-preview':name},over);};
 try{
  switch(tool){
   case'geodesic':case'segment':case'ray':{const first=resolve(steps[0]).point,g=H.geodesicFromPoints(first,z);ghost(tool==='geodesic'?H.sampleGeodesic(g):tool==='segment'?H.geodesicSegmentSamples(g,first,z,24):H.geodesicSegmentSamples(g,first,H.canonical(g).inv(H.C(H.canonical(g).phi(z).x>=H.canonical(g).phi(first).x?1:-1,0)),24),'curve');break;}
   case'bisector':{const first=resolve(steps[0]).point,g=H.geodesicFromPoints(first,z),mid=H.geodesicMidpoint(g,first,z),normal=H.rot(H.tangentAt(g,mid,z),Math.PI/2);ghost(H.sampleGeodesic(H.geodesicFromPoints(mid,H.add(mid,normal))),'perpendicular-bisector');break;}
   case'angleBisector':{const a=resolve(steps[0]).point;
    if(steps.length===1)ghost(H.sampleGeodesic(H.geodesicFromPoints(a,z)),'angle-bisector-arm');
    else{const v=resolve(steps[1]).point,ua=H.unit(H.tangentAt(H.geodesicFromPoints(v,a),v,a)),w=H.unit(H.tangentAt(H.geodesicFromPoints(v,z),v,z)),normal=H.unit(H.add(ua,w));ghost(H.sampleGeodesic(H.geodesicFromPoints(v,H.add(v,normal))),'angle-bisector');}break;}
   case'circle':{const first=resolve(steps[0]).point,circle=H.hyperbolicCircle(first,H.dist(first,z));ghost(H.sampleCircle(circle.center,circle.radius),'circle');break;}
   case'hypercycle':{const geo=resolve(steps[0]).geo,cycle=H.hypercycle(geo,H.pointToGeodesic(z,geo).distance);for(const branch of H.sampleHypercycle(cycle))ghost(branch,'hypercycle');break;}
  }
 }catch(e){/* a coincident endpoint does not yet define a preview */}
}
function drawShapePlacementGhost(host){
 drawCustomGlueGuide($('overlayLayer')||host);if(!shapePlacementEnabled())return;const preview=previewShapeAtCentre();if(!preview?.result||preview.result.kind==='error')return;
 const group=el('g',{'data-placement-ghost':usingRegularPolygonTool()?'regularPolygon':tool,stroke:'var(--accent)','stroke-width':1.15,'stroke-dasharray':'5 3',fill:'none',opacity:.48,'pointer-events':'none'},host),r=preview.result,path=(points,klein=false)=>{const d=pathD(points,false,klein);if(d)el('path',{d},group);};
 if(r.kind==='tessellation')for(const poly of r.tessellation.polygons){const d=tilingPathD(tilingSides(poly,state.view.model),true);if(d)el('path',{d},group);}
 else if(r.kind==='triangleTiling')for(const tile of r.tiling.triangles){const d=tilingPathD(tilingSides(tile.points,state.view.model),true);if(d)el('path',{d},group);}
 else if(r.kind==='domain')for(const poly of r.polygons)path(poly);
 else if(r.kind==='coordinateGrid')for(const item of r.items)path(gridItemSamples(item));
 else if(r.kind==='polygon')drawRegularPolygonPath(group,r.points,'placement');
 drawRegularPolygonPointerGhost(host);
}
function drawRegularPolygonPath(group,points,stage){
 const outline=polygonGeodesicOutline(points,'disk'),exact=state.view.model==='disk'||state.view.model==='halfplane'?exactPolygonPathD(points):null,d=exact||pathD(outline,true,state.view.model==='klein');if(!d)return;
 el('path',{d,fill:'var(--accent)','fill-opacity':.1,stroke:'none','data-regular-ghost-part':stage+'-fill'},group);
 el('path',{d,fill:'none',stroke:'var(--accent)','stroke-width':1.15,'stroke-dasharray':'5 3','data-regular-ghost-part':stage+'-outline'},group);
 for(const z of points){const p=toScreen(z);if(Number.isFinite(p.x)&&Number.isFinite(p.y))el('circle',{cx:p.x,cy:p.y,r:2.4,fill:'var(--canvas)',stroke:'var(--accent)','stroke-width':1,'data-regular-ghost-part':stage+'-vertex'},group);}
}
function drawRegularPolygonPointerGhost(host){
 if(!usingRegularPolygonTool()||!regularPolygonSession||!lastPointer)return;
 try{const spec=regularPolygonSpec(),centre=resolve(regularPolygonSession.centreId)?.point;if(!centre)return;const guide=snapPreview?.point||fromScreen(lastPointer),points=spec.mode==='angle'?H.regularPolygonFromAngle(spec.n,spec.theta,centre,guide):H.regularPolygonFromVertex(spec.n,centre,guide,H.abs(guide)>=1-1e-7);const group=el('g',{'data-regular-ghost':'pointer','pointer-events':'none',opacity:.48},host);drawRegularPolygonPath(group,points,'pointer');}catch(e){/* an incomplete or coincident pointer has no ghost */}
}


function nextToolInstruction(){
 const n=steps.length;
 switch(tool){
  case'point':return n?'Click to place another point, or select a point to edit its coordinates.':'Click the first point; click the boundary for an ideal point.';
  case'geodesic':case'segment':case'bisector':return n===1?'Now click the second point.':n?'Curve created. Click the first point of the next one.':'Click the first point.';
  case'ray':return n===1?($('quantity').value.trim()?'Now choose the geodesic or ray for the counterclockwise base angle.':'Now click the second point to give the ray direction.'):n?'Ray created. Click its start point for another.':'Click the start point, or enter an exact angle first.';
  case'angleBisector':return['Click a point on one ray.','Now click the vertex.','Now click a point on the other ray.'][n]||'Angle bisector created. Click a point on a new first ray.';
  case'midpoint':return n===1?'Now click the second point.':n?'Midpoint created. Click the first point or segment for another.':'Click the first point, or choose one segment.';
  case'perpendicular':return n?'Now click the geodesic through which to drop the perpendicular.':'Click the point for the perpendicular.';
  case'atDistance':return n?'Now click the axis geodesic; enter the exact distance above first if needed.':'Click the origin point.';
  case'circle':return $('circleMode').value==='three'?(['Click the first point on the circle.','Now click the second point on the circle.','Now click the third point on the circle.'][n]||'Circle created. Click the first point of another.'):(n?'Now click the radius point, or enter an exact radius.':'Click the centre point.');
  case'arc':return['Choose a curve.','Now click the first point on or near the curve.','Now click the second point on or near the curve.'][n]||'Arc created. Choose another curve.';
  case'regularPolygon':return steps.length?($('regularPolygonMode').value==='angle'?'Now click a direction point.':'Now click the first vertex.'):($('regularPolygonMode').value==='angle'?'Click a finite centre, or use Place at centre.':'Click the centre, or use Place at centre.');
  case'polygon':return usingRegularPolygonTool()?(steps.length?($('regularPolygonMode').value==='angle'?'Now click a direction point.':'Now click the first vertex.'):($('regularPolygonMode').value==='angle'?'Click a finite centre, or use Place at centre.':'Click the centre, or use Place at centre.')):['Click the first vertex.','Now click the second vertex.','Now click the third vertex.'][n]||'Click the next vertex, or return to the first, double-click or press Enter to finish.';
  case'hypercycle':return n?'Now click a point to set the hypercycle distance.':'Choose a base geodesic; an exact distance above finishes it immediately.';
  case'horocycle':return n?'Click a point for the base horocycle, or enter a Busemann level above.':'Click an ideal point on the boundary.';
  case'commonPerp':return n?'Now click the second geodesic.':'Click the first geodesic.';
  case'reflect':return n?'Now click the mirror geodesic.':'Click the object to reflect.';
  case'rotate':return n?'Now click the rotation centre; enter an exact angle above if needed.':'Click the object to rotate.';
  case'translate':return n?'Now click the axis geodesic; enter a signed distance above if needed.':'Click the object to translate.';
  case'measure':return measureHintInstruction();
  case'coordinateGrid':return $('gridMode').value==='fermi'?(n?'Choose a base point on the axis, or click it again for the foot from the disk centre.':'Choose an axis geodesic first.'):$('gridMode').value==='horocyclic'?(n?'Click a point for the base horocycle, or click the ideal point again for the horocycle through the centre.':'Click an ideal point on the boundary.'):'Click the polar-grid centre, or use Place at centre.';
  case'fundamental':return $('domainStatus')?.textContent||HINTS.fundamental;
  default:return HINTS[tool]||tool;
 }
}
function completedToolInstruction(){
 const name={regularPolygon:'Regular polygon',polygon:usingRegularPolygonTool()?'Regular polygon':'Polygon',point:'Point',geodesic:'Geodesic',segment:'Segment',ray:'Ray',bisector:'Perpendicular bisector',angleBisector:'Angle bisector',perpendicular:'Perpendicular',midpoint:'Midpoint',atDistance:'Point at distance',circle:'Circle',arc:'Arc',hypercycle:'Hypercycle',horocycle:'Horocycle',reflect:'Reflection',rotate:'Rotation',translate:'Translation',label:'Label',delete:'Deletion'}[tool]||'Object';
 return name+' completed. '+(tool==='point'?'Click to place another point, or select a point to edit its coordinates.':'Choose the first input for another, or change tools.');
}
function measureHintInstruction(){
 const n=steps.length,mode=measurePlan();
 if(mode==='length')return 'Click a segment or curve to measure its length.';
 if(mode==='area')return 'Click a polygon to measure area and perimeter.';
 if(mode==='pointGeo')return n?'Now click the geodesic or curve.':'Click the point first, then its geodesic.';
 if(mode==='geoGeo')return n?'Now click the second geodesic or curve.':'Click the first geodesic or curve.';
 if(mode==='angle'){
  if(objectById(steps[0])?.type==='polygon')return 'Now click the polygon vertex whose interior angle you want.';
  if(n===2&&steps.every(id=>resolve(id)?.kind==='point'))return 'Click a third point for the angle at the second.';
  if(n===1)return 'Now choose a second point or one of two curves through the vertex.';
  if(n===2)return 'Now choose the second curve through the vertex.';
  return 'Click a point on one ray, the vertex, then the other ray; or click a polygon.';
 }
 if(!n)return 'Click the first point, segment, curve or polygon to measure.';
 if(steps.every(id=>resolve(id)?.kind==='point'))return n===1?'Now click the second point for the distance.':'Click a third point for the angle at the second, or press Enter for the distance';
 return 'Click another geodesic for its angle or distance, or click the same segment again for its length.';
}
function setTool(t){setMovePlane(false);finishNudgeBurst();if(tool==='regularPolygon'&&t!=='regularPolygon'||tool==='polygon'&&t!=='polygon'&&t!=='regularPolygon')usingRegularPolygonTool()?cancelRegularPolygon(false):cancelPolygon();if(t==='regularPolygon'){setPolygonMode('regular');t='polygon';}if(t==='fundamental'){const current=editTargets().find(o=>o.type==='fundamental'),opts=domainOptionValues();syncDomainOptions(current||{...opts,sideLabels:opts.labels,generators:opts.saved});}if(tool==='generalizedTriangle'&&t!=='generalizedTriangle')cancelGtriPlacement();if(tool==='newIsometry'&&t!=='newIsometry')isoCreator=null;hoverCandidate=null;snapPreview=null;snapAttachments=[];snapMessageBackup=null;isoTransformPreviewId=null;tool=t;steps=[];syncPolygonModeControls();updateToolOptions();updateTilingOptions();document.querySelectorAll('.tool').forEach(b=>{const on=b.dataset.tool===t;b.classList.toggle('active',on);b.setAttribute('aria-pressed',on?'true':'false');});if(t==='newIsometry'&&!isoCreator){beginIsometryCreator('reflect');return;}if(t==='applyIsometry')renderIsometryApplyChoices();toolInstruction(nextToolInstruction());updateSnapButton();syncPlacementControls();schedule();}
// The thin context strip across the canvas shows only what the active tool takes; an empty strip is hidden
// (the Select tool has no tool options). The controls keep their ids and handlers, wherever they sit.
function updateToolOptions(){const wrap=$('canvasWrap');if(wrap)wrap.dataset.tool=tool;const strip=$('toolStrip');if(!strip)return;let any=false;
 for(const g of strip.querySelectorAll('[data-options-for]')){const on=g.dataset.optionsFor.split(/\s+/).includes(tool);g.hidden=!on;any=any||on;}
 // an empty strip is a blank row, so the canvas does not resize when a tool gains options
 strip.classList.toggle('empty',!any);strip.setAttribute('aria-hidden',String(!any));strip.dataset.tool=tool;strip.setAttribute('aria-hidden','false');syncGtriDiagramPanel();}
function tilingCount(id,text,error=false){const el=$(id);if(!el)return;el.textContent=text;if(error)el.dataset.error='true';else delete el.dataset.error;}
function tilingInputNumber(id){const value=val(H.parseExpr($(id).value));if(!Number.isInteger(value))throw Error(id+' must evaluate to an integer');return value;}
function tilingInputExpr(id){tilingInputNumber(id);return H.parseExpr($(id).value);}
function updateTilingOptions(){if(!$('tessCount')||!$('triCount'))return;
 try{const p=tilingInputNumber('tessP'),q=tilingInputNumber('tessQ'),layers=tilingInputNumber('tessLayers'),t=H.regularTiling(p,q,layers);tilingCount('tessCount',t.polygons.length.toLocaleString()+' polygons');}catch(e){tilingCount('tessCount',e.message,true);}
 try{const p=tilingInputNumber('triP'),q=tilingInputNumber('triQ'),r=tilingInputNumber('triR'),layers=tilingInputNumber('triLayers'),t=H.triangleTiling(p,q,r,layers);tilingCount('triCount',t.triangles.length.toLocaleString()+' triangles · '+t.polygons.length.toLocaleString()+' r-polygons');}catch(e){tilingCount('triCount',e.message,true);}
}
function initTools(){$('app').appendChild($('side'));$('canvasViewport').appendChild($('canvasWrap'));const root=$('tools');root.replaceChildren();
 buildHeaderViewControls();const history=document.createElement('div');history.id='leftHistory';history.className='iconbar';history.setAttribute('aria-label','Undo and redo');root.appendChild(history);for(const id of['undoBtn','redoBtn']){const b=$(id);b.className='tool';history.appendChild(b);}
 for(const[group,tools]of TOOL_GROUPS){
  const section=document.createElement('section');section.className='toolgroup';section.setAttribute('aria-label',group);const cap=document.createElement('div');cap.className='caption';cap.textContent=group;const grid=document.createElement('div');grid.className='toolgrid';section.append(cap,grid);root.appendChild(section);
  for(const[t,label,key]of tools.map(id=>TOOLS.find(x=>x[0]===id))){const b=document.createElement('button');b.type='button';b.className='tool';b.dataset.tool=t;b.dataset.toolName=label;b.setAttribute('aria-label',label+(key?` (${key})`:''));b.setAttribute('aria-pressed','false');b.tabIndex=0;b.innerHTML=`<svg class="icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false">${ICONS[t]||''}</svg>`;b.onclick=()=>setTool(t);b.addEventListener('keydown',e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();setTool(t);}});grid.appendChild(b);}if(group==='Select')buildSnapToolControl(grid);}
 for(const[id,name]of Object.values(PLACE_CENTRE_BUTTONS)){const group=document.querySelector(`[data-options-for="${id}"]`),b=document.createElement('button');b.type='button';b.id=name;b.className='place-centre';b.textContent='Place at centre';b.hidden=true;b.onclick=()=>makeShapeAtCentre(H.C());group.appendChild(b);}syncPlacementControls();
 setTool('select');}
function renderLayers(){const root=$('layers');root.replaceChildren();for(const l of state.layers){const row=document.createElement('div');row.className='row';const choose=document.createElement('button');choose.textContent=l.name;choose.className=l.name===state.activeLayer?'active':'';choose.style.flex='1';choose.onclick=()=>{state.activeLayer=l.name;commit();};const eye=toggle(l.visible?'◉':'○',()=>{l.visible=!l.visible;commit();renderLayers();});const lock=toggle(l.locked?'🔒':'🔓',()=>{l.locked=!l.locked;commit();renderLayers();});row.append(choose,eye,lock);root.appendChild(row);}}
function toggle(text,fn){const b=document.createElement('button');b.className='iconbtn';b.textContent=text;b.onclick=fn;return b;}
function renderStyles(){const root=$('styles'),sel=$('styleSelect'),current=sel.value||'main',p=preset();
 const plist=$('presetList');plist.replaceChildren();for(const name of PRESET_NAMES){const b=document.createElement('button');b.type='button';b.className='preset'+(name===(state.styles.preset||'paper')?' active':'');b.dataset.preset=name;b.setAttribute('role','radio');b.setAttribute('aria-checked',name===(state.styles.preset||'paper')?'true':'false');b.title=`${STYLE_PRESETS[name].label} preset`;b.innerHTML=`<span class="swatches">${STYLE_KEYS.map(k=>`<i style="background:${svgPaintFor(STYLE_PRESETS[name],k,{}).stroke}"></i>`).join('')}</span>${STYLE_PRESETS[name].label}`;b.onclick=()=>{const b4=snapshot();state.styles=clonePreset(name);commit(b4);renderStyles();message(`${STYLE_PRESETS[name].label} preset applied.`);};plist.appendChild(b);}
 root.replaceChildren();sel.replaceChildren();for(const name of STYLE_KEYS){const st=styleFor(p,name)||{};const row=document.createElement('div');row.className='small style-row';const sw=document.createElement('i');sw.className='swatch';sw.style.background=svgPaintFor(p,name,{}).stroke;sw.style.borderStyle=st.dash?'dashed':'solid';const label=document.createElement('span');label.textContent=`${name}: ${Number(st.width||0).toFixed(1)}pt ${Object.keys(DASH_PATTERNS).find(k=>DASH_PATTERNS[k]===(st.dash||''))||'custom'}`;row.append(sw,label);root.appendChild(row);const op=document.createElement('option');op.value=name;op.textContent=name;sel.appendChild(op);}sel.value=STYLE_KEYS.includes(current)?current:'main';loadStyleEditor();}
function styleColorSlot(colour){const m=/^palette:(\d+)$/.exec(String(colour||''));return m?Number(m[1]):-1;}
function loadStyleEditor(){const key=$('styleSelect').value,s=styleFor(preset(),key);if(!s)return;const slot=styleColorSlot(s.color);$('styleColorRole').value=slot>=0?'palette':'hex';$('styleColor').value=resolveColourHex(slot>=0?preset().palette[slot]:s.color||'#000000',preset());$('styleColorText').value=slot>=0?preset().palette[slot]:s.color||'black';renderRecentColours($('styleRecentColours'),value=>setStyleColour(value));$('styleWidth').value=s.width;$('styleDash').value=s.dash||'';if(![...$('styleDash').options].some(o=>o.value===(s.dash||''))){const o=document.createElement('option');o.value=s.dash;o.textContent='custom '+s.dash;$('styleDash').appendChild(o);$('styleDash').value=s.dash;}$('stylePointShape').value=s.pointShape||'disk';$('stylePointSize').value=s.pointSize||3;$('styleLabelSize').value=s.labelSize||13;$('styleArrows').value=s.arrows||'none';$('styleTicks').value=String(s.ticks||0);$('styleMarks').value=s.marks||'arc1';$('styleMarksRow').hidden=key!=='measurement';$('styleArcRadiusRow').hidden=key!=='measurement';$('styleArcRadius').value=H.pretty(typeof s.arcRadius==='number'?numberExpr(s.arcRadius):s.arcRadius??numberExpr(DEFAULT_ANGLE_ARC_MM));}
function editStyle(mutate){const key=$('styleSelect').value;if(!STYLE_KEYS.includes(key))return;const before=snapshot();mutate(state.styles.styles[key]);commit(before);renderStyles();}
function setStyleColour(colour){const text=String(colour),parsed=/^palette:\d+$/.test(text)?{value:text}:parseColourInput(text);rememberColour(parsed.value);editStyle(s=>{s.color=parsed.value;});}
