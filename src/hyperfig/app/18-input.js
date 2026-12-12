// ---- Context menu (right click on the canvas) ----
// Menus are plain buttons in one floating panel; submenus swap the panel's content. Keyboard: arrows move,
// Enter activates, Escape or a click outside closes.
let contextMenu=null;
function extendObjectToGeodesic(id){const o=objectById(id);if(!o||!['segment','ray','arc'].includes(o.type))return null;const before=snapshot(),g=newObject('geodesic',{parents:o.type==='arc'?o.parents.slice(1,3):[...o.parents],mode:o.mode==='angleFrom'?'angleFrom':'through',angle:o.angle,direction:o.direction,style:o.style,override:o.override?{...o.override}:undefined});selected=new Set([g.id]);commit(before);message('Extended to a complete geodesic.');return g;}
function trimChoices(geoId,pointId){
 const g=objectById(geoId),p=objectById(pointId);if(!g||!['geodesic','arc'].includes(g.type)||!p||p.type!=='point')return[];
 if(g.type==='arc'&&objectById(g.parents[0])?.type!=='geodesic')return[];
 const result=resolve(geoId),geo=result?.geo,point=resolve(pointId).point;if(!geo||!point||Math.abs(H.abs(point)-1)<1e-7||H.pointToGeodesic(point,geo).distance>1e-7)return[];
 if(g.type==='arc'){const f=H.canonical(geo),x=f.phi(point).x,a=f.phi(result.from).x,b=f.phi(result.to).x;if(x<Math.min(a,b)-1e-7||x>Math.max(a,b)+1e-7)return[];}
 return g.parents.slice(g.type==='arc'?1:0,g.type==='arc'?3:2).map((id,which)=>{const anchor=objectById(id);return anchor&&anchor.type==='point'&&id!==pointId?{which,id:anchor.id,label:anchor.label||id+1}:null;}).filter(Boolean);
}
function trimGeodesicToPoint(geoId,pointId,which){const choices=trimChoices(geoId,pointId),choice=choices.find(x=>x.which===which),g=objectById(geoId);if(!choice)return message('Trim needs a different finite defining point on this geodesic or arc.',true);const before=snapshot(),s=newObject('segment',{parents:[choice.id,pointId],mode:'through',style:g.style,override:g.override?{...g.override}:undefined}),dependents=state.objects.some(o=>o.id!==g.id&&(o.parents.includes(g.id)||(o.components||[]).includes(g.id)));if(dependents)g.visible=false;else state.objects=state.objects.filter(o=>o.id!==g.id);selected=new Set([s.id]);commit(before);return s;}
function contextCanCentre(){const ids=contextIds();return ids.length>0&&!!centreTarget(ids);}
function contextHasSavedIsometries(){return state.objects.some(o=>o.type==='isometry')&&applySourceIds(contextIds()).length>0;}
function makeContextStyleItems(){const style=[{header:'Apply style'},...STYLE_KEYS.map(k=>({label:k,action:()=>setStyleName(contextIds(),k)})),{header:'Preset'},...PRESET_NAMES.map(n=>({label:STYLE_PRESETS[n].label,action:()=>{const b=snapshot();state.styles=clonePreset(n);commit(b);renderStyles();}}))],curveTypes=['geodesic','segment','ray','arc','circle','hypercycle','horocycle','polygon','commonPerp'],targets=contextIds().map(objectById);if(targets.every(o=>curveTypes.includes(o.type)||o.type==='image'&&curveTypes.includes(o.sourceType)))style.push({header:'Arrows'},...ARROW_MODES.map(v=>({id:'arrows-'+v,label:v==='middle2'?'middle ×2':v,action:()=>setOverride(contextIds(),'arrows',v)})));if(targets.every(o=>['segment','arc','polygon'].includes(o.type)||o.type==='image'&&['segment','arc','polygon'].includes(o.sourceType)))style.push({header:'Ticks'},...TICK_COUNTS.map(v=>({id:'ticks-'+v,label:v?String(v):'none',action:()=>setOverride(contextIds(),'ticks',v)})));if(targets.every(o=>o.type==='measure'&&measureData(o).kind==='angle'))style.push({header:'Angle marks'},...ANGLE_MARK_MODES.map(v=>({id:'marks-'+v,label:v,action:()=>setOverride(contextIds(),'marks',v)})));style.push({header:'Reset'},{id:'reset-all',label:'Reset all overrides',action:()=>resetAllOverrides(contextIds())});return style;}
const CONTEXT_ITEMS=[
 {id:'colour',label:'Stroke colour',submenu:()=>[...preset().palette.map((c,i)=>({label:c,swatch:resolveColourHex(c,preset()),action:()=>setOverride(contextIds(),'color',`palette:${i}`)})),
   {id:'custom',label:'Custom',action:()=>customColour()},{id:'reset-colour',label:'Reset to style',action:()=>setOverride(contextIds(),'color',undefined)}]},
 {id:'thickness',label:'Thickness',submenu:()=>[{header:'Thickness'},{label:'thin (0.3 pt)',action:()=>setOverride(contextIds(),'width',.3)},{label:'normal (0.6 pt)',action:()=>setOverride(contextIds(),'width',.6)},{label:'fat (1 pt)',action:()=>setOverride(contextIds(),'width',1)},{label:'ultrafat (1.6 pt)',action:()=>setOverride(contextIds(),'width',1.6)},{id:'reset-width',label:'Reset to style',action:()=>setOverride(contextIds(),'width',undefined)}]},
 {id:'dash',label:'Dash',submenu:()=>[{header:'Dash'},{label:'solid',action:()=>setOverride(contextIds(),'dash','')},{label:'dashed',action:()=>setOverride(contextIds(),'dash','5 3')},{label:'dotted',action:()=>setOverride(contextIds(),'dash','1.2 2')},{label:'dash-dotted',action:()=>setOverride(contextIds(),'dash','5 2 1.2 2')},{id:'reset-dash',label:'Reset to style',action:()=>setOverride(contextIds(),'dash',undefined)}]},
 {id:'fill',when:()=>contextIds().every(id=>['polygon','tessellation','triangleTiling'].includes(objectById(id)?.type)),label:'Fill',submenu:()=>[{header:'Fill'},{id:'fill-none',label:'none',action:()=>setOverride(contextIds(),'fill','none')},{id:'fill-light',label:'light',action:()=>setOverride(contextIds(),'fill','light')},{header:'Palette'},...preset().palette.map((c,i)=>({label:`Palette ${i+1}`,swatch:c,action:()=>{setOverride(contextIds(),'fill','palette');setOverride(contextIds(),'color',`palette:${i}`);}})),{header:'Opacity'},...[.05,.1,.2,.35,.5].map(op=>({label:`${Math.round(op*100)}%`,action:()=>{setOverride(contextIds(),'fill','light');setOverride(contextIds(),'fillOpacity',op);}}))]},
 {id:'points',when:()=>contextIds().every(id=>objectById(id)?.type==='point'),label:'Points',submenu:()=>[{header:'Size'},{label:'tiny',action:()=>setOverride(contextIds(),'pointSize',2)},{label:'normal',action:()=>setOverride(contextIds(),'pointSize',3)},{label:'large',action:()=>setOverride(contextIds(),'pointSize',5)},{header:'Shape'},...POINT_SHAPES.map(sh=>({label:sh,action:()=>setOverride(contextIds(),'pointShape',sh)}))]},
 {id:'style',label:'Style',submenu:makeContextStyleItems},
 {separator:'Style'},
 ()=>{const ids=contextIds();if(ids.length!==1)return null;const o=objectById(ids[0]);return['segment','ray'].includes(o?.type)||o?.type==='arc'&&!!resolve(o.id)?.geo?{id:'extend',label:'Extend to complete geodesic',action:()=>extendObjectToGeodesic(ids[0])}:null;},
 ()=>{const ids=contextIds();if(ids.length!==2)return null;const geo=ids.find(id=>['geodesic','arc'].includes(objectById(id)?.type)),point=ids.find(id=>objectById(id)?.type==='point'),choices=geo&&point&&trimChoices(geo,point);if(!choices?.length)return null;return{id:'trim',label:'Trim to selected point',submenu:()=>choices.map(choice=>({id:'trim-'+choice.which,label:'From '+choice.label+' to selected point',action:()=>trimGeodesicToPoint(geo,point,choice.which)}))};},
 ()=>contextIds().length===1&&['geodesic','segment','ray'].includes(objectById(contextIds()[0])?.type)&&surfaceDomains().length?{id:'continue-pairings',label:'Continue through pairings',action:()=>continueThroughPairings(contextIds()[0],surfaceDomains()[0].id)}:null,
 {id:'centre-here',when:contextCanCentre,label:'Centre here',action:()=>centreOnIds(contextIds())},
 {id:'centre-selection',when:contextCanCentre,label:'Centre on selection',action:()=>centreOnSelection()},
 {separator:'View'},
 {id:'label',label:'Label',action:()=>setLabelDialog()},
 {id:'reset-label-position',when:()=>contextIds().some(id=>{const o=objectById(id);return o&&(o.labelPosition||o.labelOffset);}),label:'Reset label position',action:()=>resetLabelPositions(contextIds())},
 {id:'apply-isometry',when:contextHasSavedIsometries,label:'Apply isometry',submenu:()=>[...state.objects.filter(o=>o.type==='isometry').map(o=>({id:'apply-iso-'+o.id,label:o.label,action:()=>{const ids=contextIds();isoApplyId=o.id;const old=isoApplyAction;isoApplyAction='copy';applySavedIsometry(o.id,ids);isoApplyAction=old;}})),{id:'new-isometry',label:'New isometry',action:()=>beginIsometryCreator('reflect')}]},
 {id:'bring-front',disabled:()=>!stackingPlan('front',contextIds()),label:'Bring to front',action:()=>stackingOrder('front',contextIds())},
 {id:'bring-forward',disabled:()=>!stackingPlan('forward',contextIds()),label:'Bring forward',action:()=>stackingOrder('forward',contextIds())},
 {id:'send-backward',disabled:()=>!stackingPlan('backward',contextIds()),label:'Send backward',action:()=>stackingOrder('backward',contextIds())},
 {id:'send-back',disabled:()=>!stackingPlan('back',contextIds()),label:'Send to back',action:()=>stackingOrder('back',contextIds())},
 {separator:'Stacking'},
 {id:'copy-selection',label:'Copy',action:()=>writeClipboard(contextIds())},
 {id:'cut-selection',label:'Cut',action:()=>writeClipboard(contextIds(),true)},
 {id:'paste-selection',when:()=>!!readClipboard()?.objects?.length,label:'Paste',action:()=>pasteStoredClipboard()},
 {id:'duplicate-selection',label:'Duplicate',action:()=>duplicateSelection(contextIds())},
 {id:'group-selection',when:()=>selectionUnits(contextIds()).length>1,label:'Group',action:()=>makeSelectionGroup(contextIds())},
 {id:'ungroup-selection',when:()=>selectionTopUnits(contextIds()).some(id=>objectById(id)?.type==='group'),label:'Ungroup',action:()=>ungroupSelection(contextIds())},
 ()=>contextIds().map(objectById).some(o=>o&&o.type==='image')?{id:'detach-isometry',label:'Detach',action:()=>detachImages(contextIds())}:null,
 ()=>contextIds().map(objectById).some(o=>o&&o.type==='text')?{id:'textmenu',label:'Text',submenu:()=>textSubmenu()}:null,
 {separator:'Edit'},
 {id:'hide',label:'Hide',action:()=>{const b=snapshot();for(const o of contextIds().map(objectById).filter(Boolean))o.visible=false;commit(b);}},
 {id:'layer',label:'Layer',submenu:()=>[{header:'Move to layer'},...state.layers.map(l=>({label:l.name,action:()=>{const b=snapshot();for(const o of contextIds().map(objectById).filter(Boolean))o.layer=l.name;commit(b);}}))]},
 {separator:'Layer'},
 {id:'delete',label:'Delete',action:()=>deleteSelection(contextIds())}
];
function contextIds(){return editTargets().map(o=>o.id);}
function customColour(){const o=objectById(contextIds()[0]),cur=String(effectivePaint(o||{}).color||'black'),v=prompt('Stroke colour (hex or xcolor, e.g. #1f77b4 or red!70!black):',cur);if(v===null)return;try{applyObjectColour(contextIds(),v);}catch(e){message(e.message,true);}}
function setLabelDialog(){const ids=contextIds(),o=objectById(ids[0]);if(!o)return;const v=prompt('Label (LaTeX-ish):',o.label||'');if(v===null)return;const b=snapshot();for(const x of ids.map(objectById).filter(Boolean))x.label=v;commit(b);}
let contextSubmenu=null,contextSubmenuTrigger=null,submenuOpenTimer=0,submenuCloseTimer=0;
function clearSubmenuTimers(){clearTimeout(submenuOpenTimer);clearTimeout(submenuCloseTimer);}
function closeContextSubmenu(focus=false){clearSubmenuTimers();if(contextSubmenu)contextSubmenu.remove();contextSubmenu=null;const trigger=contextSubmenuTrigger;if(trigger)trigger.setAttribute('aria-expanded','false');contextSubmenuTrigger=null;if(focus&&trigger)trigger.focus();}
function safeSubmenuTriangle(ev){if(!contextSubmenu||!contextSubmenuTrigger)return false;const a=contextSubmenuTrigger.getBoundingClientRect(),b=contextSubmenu.getBoundingClientRect(),x=b.left<a.left?b.left:b.right,p={x:a.left+a.width/2,y:a.top+a.height/2},q={x,y:b.top},r={x,y:b.bottom},m={x:ev.clientX,y:ev.clientY},cross=(u,v,w)=>(v.x-u.x)*(w.y-u.y)-(v.y-u.y)*(w.x-u.x);return cross(p,q,m)*cross(p,q,r)>=0&&cross(q,r,m)*cross(q,r,p)>=0&&cross(r,p,m)*cross(r,p,q)>=0;}
function scheduleSubmenuClose(ev){clearTimeout(submenuCloseTimer);submenuCloseTimer=setTimeout(()=>{if(!contextSubmenu?.matches(':hover')&&!contextSubmenuTrigger?.matches(':hover'))closeContextSubmenu(false);},safeSubmenuTriangle(ev)?450:160);}
function scheduleSubmenuOpen(item,key,trigger){clearSubmenuTimers();submenuOpenTimer=setTimeout(()=>openContextSubmenu(item,key,trigger),175);}
function buildContextMenu(items,parent,path){items.forEach((item,index)=>{if(item.separator){const h=document.createElement('div');h.className='ctx-separator';h.setAttribute('role','separator');h.dataset.section=item.separator;parent.appendChild(h);return;}if(item.header){const h=document.createElement('div');h.className='ctx-header';h.textContent=item.header;parent.appendChild(h);return;}
 const b=document.createElement('button');b.type='button';b.className='ctx-item';b.dataset.ctx=item.id||`${path}${index}`;b.setAttribute('role','menuitem');b.disabled=typeof item.disabled==='function'?!!item.disabled():!!item.disabled;if(item.submenu){b.setAttribute('aria-haspopup','menu');b.setAttribute('aria-expanded','false');}
 if(item.swatch){const sw=document.createElement('i');sw.className='sw';sw.style.background=item.swatch;b.appendChild(sw);}
 const t=document.createElement('span');t.textContent=item.label;b.appendChild(t);
 if(item.submenu){const g=document.createElement('span');g.className='ctx-more';g.textContent='';b.appendChild(g);b.onclick=()=>{clearSubmenuTimers();openContextSubmenu(item,path+index,b);};b.onpointerenter=()=>scheduleSubmenuOpen(item,path+index,b);b.onpointerleave=scheduleSubmenuClose;}
 else b.onclick=()=>{closeContextMenu();item.action();};
 if(!item.submenu&&contextSubmenu)b.onpointerenter=ev=>{if(parent!==contextSubmenu)scheduleSubmenuClose(ev);};contextSubmenu?.addEventListener('pointerenter',clearSubmenuTimers,{once:true});
 b.onkeydown=e=>{if((e.key==='ArrowRight'||e.key==='Enter')&&item.submenu){e.preventDefault();openContextSubmenu(item,path+index,b);}else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const all=[...parent.querySelectorAll('.ctx-item:not(:disabled)')],i=all.indexOf(b),n=all[(i+(e.key==='ArrowDown'?1:-1)+all.length)%all.length];n&&n.focus();}else if(e.key==='Escape'||(e.key==='ArrowLeft'&&contextSubmenu)){e.preventDefault();if(contextSubmenu)closeContextSubmenu(true);else closeContextMenu();}else if(e.key==='ArrowLeft'){e.preventDefault();closeContextMenu();}};
 parent.appendChild(b);});}
function openContextMenu(x,y,ids){if(!ids||!ids.length)return;closeContextMenu();const menu=document.createElement('div');menu.id='contextMenu';menu.className='ctx';menu.setAttribute('role','menu');menu.setAttribute('aria-label','Object menu');menu.dataset.for=ids.join(' ');const host=document.getElementById('app')||document.body;host.appendChild(menu);contextMenu=menu;showContextRoot();
 const mw=menu.getBoundingClientRect();menu.style.left=`${Math.max(6,Math.min(x,window.innerWidth-mw.width-6))}px`;menu.style.top=`${Math.max(6,Math.min(y,window.innerHeight-mw.height-6))}px`;menu.querySelector('.ctx-item:not(:disabled)')?.focus();}
function showContextRoot(){if(!contextMenu)return;closeContextSubmenu(false);contextMenu.replaceChildren();const title=document.createElement('div');title.className='ctx-title';const ids=contextIds();title.textContent=ids.length>1?`${ids.length} objects`:((objectById(ids[0])||{}).label||'object');contextMenu.appendChild(title);buildContextMenu(CONTEXT_ITEMS.filter(item=>!item.when||item.when()).map(entry=>typeof entry==='function'?entry():entry).filter(Boolean),contextMenu,'');}
function openContextSubmenu(item,key,trigger){if(!contextMenu)return;if(contextSubmenuTrigger===trigger){contextSubmenu?.querySelector('.ctx-item')?.focus();return;}closeContextSubmenu(false);const sub=document.createElement('div');sub.className='ctx ctx-submenu';sub.setAttribute('role','menu');sub.dataset.parent=trigger.dataset.ctx||key;document.getElementById('app').appendChild(sub);contextSubmenu=sub;contextSubmenuTrigger=trigger;trigger.setAttribute('aria-expanded','true');
 buildContextMenu(item.submenu().map(entry=>typeof entry==='function'?entry():entry),sub,key);const r=trigger.getBoundingClientRect(),box=sub.getBoundingClientRect();let x=r.right+3;if(x+box.width>innerWidth-6)x=r.left-box.width-3;sub.style.left=Math.max(6,Math.min(x,innerWidth-box.width-6))+'px';sub.style.top=Math.max(6,Math.min(r.top-4,innerHeight-box.height-6))+'px';sub.addEventListener('pointerenter',clearSubmenuTimers);sub.addEventListener('pointerleave',scheduleSubmenuClose);sub.querySelector('.ctx-item:not(.ctx-back)')?.focus();}
function closeContextMenu(){closeContextSubmenu(false);if(contextMenu){contextMenu.remove();contextMenu=null;}}
function openCanvasContextMenu(ev){ev.preventDefault();ev.stopPropagation();rightPress=true;setTimeout(()=>{rightPress=false;},0);
 const rect=$('canvas').getBoundingClientRect(),p={x:ev.clientX-rect.left,y:ev.clientY-rect.top};
 const id=objectAtScreenPoint(p);
 if(!id||contextMenu)return;
 // Selection first, then the menu: the menu's target list is passed in, so no re-render happens under it.
 const units=selectionUnits([id]);if(!(units.every(id=>selected.has(id))&&selected.size>1))selected=new Set(units);
 const ids=[...selected];openContextMenu(ev.clientX,ev.clientY,ids);}
let polyCursor=null;
let measureCycle={sig:null,i:0};
let pendingSegment=null;
let rightPress=false;
let contextAnchor=null;
function segmentDistance(p,a,b){const dx=b.x-a.x,dy=b.y-a.y,len2=dx*dx+dy*dy;let t=len2<1e-12?0:((p.x-a.x)*dx+(p.y-a.y)*dy)/len2;t=Math.max(0,Math.min(1,t));return Math.hypot(p.x-(a.x+dx*t),p.y-(a.y+dy*t));}
// The object under the cursor for the context menu: the polyline distance to its drawn path, not just its
// sample vertices, with the same 12 px tolerance the left-click hit stroke uses. Points are tested first
// (a point on a curve wins), then the nearest curve.
function objectAtScreenPoint(p){const ids=objectsInDrawOrder().filter(o=>o.visible&&layerOK(o)).map(o=>o.id);
 let pointId=null,pd=14; // a point's own radius beats everything drawn under it: a label sits ~11 px off its anchor, and rarer picks lose to the object they name
 for(const id of ids){const o=objectById(id);if(!o||o.type!=='point')continue;const r=resolve(id);if(!r||!r.point)continue;const s=toScreen(r.point);if(!Number.isFinite(s.x))continue;const d=Math.hypot(s.x-p.x,s.y-p.y);if(d<pd){pd=d;pointId=id;}}
 if(pointId)return pointId;
 let best=null,bd=12;const order=ids.slice().reverse(); // topmost first: a later object is drawn over an earlier one
 for(const id of order){for(const branch of screenPaths.get(id)||[])for(let k=1;k<branch.length;k++){const a=toScreen(branch[k-1]),b=toScreen(branch[k]);if(!Number.isFinite(a.x)||!Number.isFinite(b.x))continue;const d=segmentDistance(p,a,b);if(d<bd){bd=d;best=id;}}if(best)break;}
 return best;}
function pointerPos(ev){const r=$('canvas').getBoundingClientRect();return{x:ev.clientX-r.left,y:ev.clientY-r.top};}
function targetId(ev){const e=ev.target.closest&&ev.target.closest('[data-id]');if(!e||e.closest('[data-label-handle]')||e.dataset.label==='1')return null;return e.dataset.id;}
function snapPoint(z,exclude=null,disable=false){if(!state.snap||disable)return{z};let best=z,bd=12/state.view.scale,on=null;for(const o of state.objects){if(!o.visible||!layerOK(o)||o.id===exclude)continue;const r=resolve(o.id);if(r&&r.point){const d=H.abs(H.sub(r.point,z));if(d<bd){bd=d;best=r.point;on=o.id;}}}
 for(const[id,branches]of screenPaths){if(id===exclude)continue;const o=objectById(id);if(!o||!o.visible)continue;for(const branch of branches)for(let i=1;i<branch.length;i++){const q=nearestOnModelSegment(z,branch[i-1],branch[i]),d=H.abs(H.sub(q,z));if(d<bd){bd=d;best=q;on=id;}}}
 // An intersection outranks either curve through it: hovering directly on a curve must not hide the crossing.
 const nearby=[];for(const[id,branches]of screenPaths){if(id===exclude)continue;const o=objectById(id);if(!o||!o.visible||!layerOK(o))continue;for(const branch of branches)for(let i=1;i<branch.length;i++){const a=branch[i-1],b=branch[i],mx=Math.max(Math.abs(a.x-z.x),Math.abs(a.y-z.y),Math.abs(b.x-z.x),Math.abs(b.y-z.y));if(mx<.04)nearby.push([a,b,id]);}}
 const pairs=new Set();for(let i=0;i<nearby.length;i++)for(let j=i+1;j<nearby.length;j++)if(nearby[i][2]!==nearby[j][2])pairs.add([nearby[i][2],nearby[j][2]].sort().join('|'));
 let intersection=null,id=12/state.view.scale;for(const key of pairs){const ids=key.split('|'),p=intersectionForResults(resolve(ids[0]),resolve(ids[1]),z);if(!p)continue;const d=H.abs(H.sub(p,z));if(d<id){id=d;intersection={point:p,ids};}}
 if(!intersection)for(let i=0;i<nearby.length;i++)for(let j=i+1;j<nearby.length;j++){if(nearby[i][2]===nearby[j][2])continue;const p=segmentIntersection(...nearby[i],...nearby[j]);if(p){const d=H.abs(H.sub(p,z));if(d<id){id=d;intersection={point:p,ids:[nearby[i][2],nearby[j][2]]};}}}
 if(intersection){best=intersection.point;on={kind:'intersection',ids:intersection.ids};}
 if(!on&&Math.abs(H.abs(z)-1)<12/state.view.scale){best=H.unit(z);on='boundary';}
 if(state.grid==='euclidean'){const step=objectNumber(state.gridStep),q=modelPoint(best),rounded=H.C(Math.round(q.x/step)*step,Math.round(q.y/step)*step),candidate=state.view.model==='disk'?rounded:state.view.model==='band'?H.fromBand(rounded):H.fromUhp(rounded);if(H.abs(H.sub(candidate,z))<bd)best=candidate;}
 return{z:best,on};
}
function segmentIntersection(a,b,c,d){const den=H.cross(H.sub(b,a),H.sub(d,c));if(Math.abs(den)<1e-10)return null;const t=H.cross(H.sub(c,a),H.sub(d,c))/den,u=H.cross(H.sub(c,a),H.sub(b,a))/den;return t>=0&&t<=1&&u>=0&&u<=1?H.lerp(a,b,t):null;}
function createPointAt(z,ideal=false){return newObject('point',{x:numberExpr(z.x),y:numberExpr(z.y),ideal:ideal||Math.abs(H.abs(z)-1)<1e-6,parents:[]});}
function ensurePoint(ev,z,commitNow=true){const disabled=ev&&(ev.altKey||ev.shiftKey),id=disabled?null:(targetId(ev)||pickAtScreenPoint(pointerPos(ev))),o=objectById(id),r=o&&resolve(id),picked=disabled?null:objectById(pickAtScreenPoint(pointerPos(ev)));if(picked&&picked.type==='point')return picked.id;if(r&&r.point&&o.type==='point')return o.id;const snapped=snapPoint(z,null,disabled);if(snapped.on){if(typeof snapped.on==='object'&&snapped.on.kind==='intersection'){const before=snapshot(),q=snapped.z,p=newObject('point',{x:numberExpr(q.x),y:numberExpr(q.y),parents:snapped.on.ids,mode:'intersection'});if(commitNow)commit(before);return p.id;}const so=objectById(snapped.on);if(so&&so.type==='point')return so.id;if(so){const before=snapshot(),q=snapped.z,p=newObject('point',{x:numberExpr(q.x),y:numberExpr(q.y),parents:[so.id],mode:'onObject'});if(commitNow)commit(before);return p.id;}}
 const q=snapped.z;if(Math.abs(H.abs(q)-1)<12/state.view.scale)return constructPoint(H.unit(q),true,commitNow).id;return constructPoint(q,false,commitNow).id;}
function isPlaceholderLabel(o){return !!o.label&&new RegExp('^'+o.type[0].toUpperCase()+'\\d+$').test(o.label);}
function uniquePlaceholder(prefix){let name=prefix,i=2;while(state.objects.some(x=>x.label===name))name=prefix+(i++);return name;}
function constructPoint(z,ideal=false,commitNow=true){const before=snapshot();const others=state.objects.filter(x=>!isPlaceholderLabel(x)).map(x=>x.label).concat(steps.map(p=>objectById(p)&&objectById(p).label).filter(Boolean));const o=newObject('point',{x:numberExpr(z.x),y:numberExpr(z.y),ideal:ideal||Math.abs(H.abs(z)-1)<1e-6,parents:[]});o.label=pointLabelNameSequence(1,others)[0];if(commitNow)commit(before);return o;}
function requireType(ev,kinds,near=false){const direct=objectById(targetId(ev));if(direct&&kinds.includes(direct.type))return direct;if(!near)return null;for(const id of pickCandidatesAtScreenPoint(pointerPos(ev))){const o=objectById(id);if(o&&kinds.includes(o.type))return o;}return null;}
function rayOrientationFromClick(id,startId,z){const g=resolve(id).geo,a=resolve(startId).point,foot=H.pointToGeodesic(a,g).foot;return H.dot(H.sub(z,foot),H.sub(g.endpoints[1],foot))<0?-1:1;}
function exactQuantity(fallback){const s=$('quantity').value.trim();if(!s)return{expr:H.Num(Number(fallback)),exact:false};return{expr:['rotate','ray'].includes(tool)?parseAngleExpr(s):H.parseExpr(s),exact:true};}
function consumeQuantity(){$('quantity').value='';$('quantityInfo').textContent='Used by circle, distance, angle, hypercycle and horocycle tools.';}
function constructionClick(ev){const objectsBeforeAction=state.objects.length;toolInstruction(nextToolInstruction());interactionMessage=false;if(suppressRecentreClick){suppressRecentreClick=false;return;}const z=fromScreen(pointerPos(ev));if(state.view.model!=='halfplane'&&H.abs(z)>1+12/state.view.scale)return;let o,id,r;
 if(usingRegularPolygonTool()){regularPolygonClick(ev,z);return;}
 if(shapePlacementEnabled()){makeShapeAtCentre(z,ev);return;}
 try{switch(tool){
 case'point':{const p=ensurePoint(ev,z);selected=new Set([p]);break;}
 case'geodesic':case'segment':case'bisector':{steps.push(ensurePoint(ev,z));if(steps.length===2){addObject(tool==='segment'?tool:'geodesic',{parents:[...steps],mode:tool==='bisector'?'bisector':'through'});steps=[];}break;}
 case'ray':{if($('quantity').value.trim()){if(!steps.length){steps.push(ensurePoint(ev,z));message('Choose the geodesic or ray for the counterclockwise base angle.');}else{o=requireType(ev,['geodesic','ray'],true);if(!o)return message('Choose a geodesic or ray for the base angle.',true);const q=exactQuantity(0);addObject('ray',{parents:[steps[0],o.id],mode:'angleFrom',angle:q.expr,direction:o.type==='geodesic'?rayOrientationFromClick(o.id,steps[0],z):1});steps=[];}}else{steps.push(ensurePoint(ev,z));if(steps.length===2){addObject('ray',{parents:[...steps],mode:'through'});steps=[];}}break;}
 case'midpoint':{if(!steps.length){o=requireType(ev,['segment']);if(o){addObject('point',{parents:[o.id],mode:'midpoint',style:'accent'});break;}steps.push(ensurePoint(ev,z));break;}steps.push(ensurePoint(ev,z));const pts=steps.map(id=>resolve(id)?.point);if(pts.some(p=>p&&Math.abs(H.abs(p)-1)<1e-7)){steps=[];message('No hyperbolic midpoint exists when either point is ideal.',true);break;}addObject('point',{parents:[...steps],mode:'midpoint',style:'accent'});steps=[];break;}
 case'angleBisector':{steps.push(ensurePoint(ev,z));if(steps.length===3){addObject('geodesic',{parents:[...steps],mode:'angleBisector'});steps=[];}break;}
 case'perpendicular':{if(!steps.length)steps.push(ensurePoint(ev,z));else{o=requireType(ev,['geodesic']);if(!o)return message('Choose a geodesic.',true);addObject('geodesic',{parents:[steps[0],o.id],mode:'perpendicular',style:'main'});steps=[];}break;}
 case'atDistance':{if(!steps.length)steps.push(ensurePoint(ev,z));else{o=requireType(ev,['geodesic'],true);if(!o)return message('Choose a geodesic.',true);const q=exactQuantity(1),a=resolve(steps[0]).point,g=resolve(o.id).geo,x=H.canonical(g).phi(a).x;q.sign=window.confirm('Positive direction along the geodesic? OK = positive, Cancel = negative')?1:-1;const d=val(q.expr)*(x<0?-q.sign:q.sign);q.signExpr=d===val(q.expr)?q.expr:H.Op('*',H.R(-1),q.expr);addObject('point',{parents:[steps[0],o.id],mode:'atDistance',distance:q.signExpr,style:'accent'});steps=[];}break;}
 case'circle':{if($('circleMode').value==='three'){steps.push(ensurePoint(ev,z));if(steps.length===3){addObject('circle',{parents:[...steps],mode:'three'});steps=[];}}else{if(!steps.length){steps.push(ensurePoint(ev,z));if($('quantity').value.trim()){const q=exactQuantity(1);addObject('circle',{parents:[steps[0]],mode:'radius',radius:q.expr});steps=[];}}else{const b=ensurePoint(ev,z),center=resolve(steps[0]).point,p=resolve(b).point,q=exactQuantity(H.dist(center,p));addObject('circle',{parents:[steps[0]],mode:'radius',radius:q.expr});steps=[];}}break;}
 case'arc':{if(!steps.length){o=requireType(ev,['geodesic','ray','circle','hypercycle','horocycle']);if(!o)return message('Choose a curve.',true);steps.push(o.id);}else{steps.push(ensurePoint(ev,z));if(steps.length===3){addObject('arc',{parents:[...steps]});steps=[];}}break;}
 case'polygon':{break;} // the polygon tool takes its own clicks (see polygonClick)
 case'hypercycle':{if(!steps.length){o=requireType(ev,['geodesic']);if(!o)return message('Choose a geodesic.',true);if($('quantity').value.trim()){const q=exactQuantity(1);addObject('hypercycle',{parents:[o.id],distance:q.expr});}else steps.push(o.id);}else{const p=ensurePoint(ev,z);addObject('hypercycle',{parents:[steps[0],p]});steps=[];}break;}
 case'horocycle':{if(!steps.length){const p=ensurePoint(ev,z),point=resolve(p).point;if(Math.abs(H.abs(point)-1)>1e-5)return message('The first point must be ideal (on the boundary).',true);if($('quantity').value.trim()){const q=exactQuantity(0);addObject('horocycle',{parents:[p],level:q.expr});}else steps.push(p);}else{const p=ensurePoint(ev,z);addObject('horocycle',{parents:[steps[0],p]});steps=[];}break;}
 case'commonPerp':{o=requireType(ev,['geodesic']);if(!o)return message('Choose two geodesics.',true);steps.push(o.id);if(steps.length===2){const cp=addObject('commonPerp',{parents:[...steps]});steps=[];if(!cp)return;const rr=resolve(cp.id);if(rr.kind==='error')message(rr.error,true);else message(rr.geodesic?'Common perpendicular; distance '+fmt(rr.distance):'Distance 0 — no common perpendicular ('+rr.kind+')');}break;}
 case'reflect':case'rotate':case'translate':{if(!steps.length){id=targetId(ev);if(!objectById(id))return message('Choose an object.',true);steps.push(id);}else if(tool==='reflect'||tool==='translate'){o=requireType(ev,['geodesic']);if(!o)return message('Choose a geodesic.',true);if(tool==='reflect')addObject('image',{parents:[steps[0],o.id],mode:'reflect'});else{const q=exactQuantity(1);addObject('image',{parents:[steps[0],o.id],mode:'translate',distance:q.expr});}steps=[];}else{const p=ensurePoint(ev,z),q=exactQuantity(Math.PI/3);addObject('image',{parents:[steps[0],p],mode:'rotate',angle:q.expr});steps=[];}break;}
 case'newIsometry':{isometryCreatorClick(ev);break;}
 case'applyIsometry':{id=pickAtScreenPoint(pointerPos(ev));if(!objectById(id)||objectById(id).type==='isometry')return message('Choose a drawable object.',true);applySavedIsometry(isoApplyId,[id],true);selected=new Set();renderIsometryApplyChoices();break;}
 case'measure':{measureClick(ev);break;}
 case'tessellation':{const p=tilingInputExpr('tessP'),q=tilingInputExpr('tessQ'),layers=tilingInputExpr('tessLayers');try{const t=H.regularTiling(tilingInputNumber('tessP'),tilingInputNumber('tessQ'),tilingInputNumber('tessLayers'));addObject('tessellation',{parents:[],p,q,layers});message(t.polygons.length.toLocaleString()+' polygons in '+tilingInputNumber('tessLayers')+' vertex-corona layers.');}catch(e){message(e.message,true);}break;}
 case'triangleTiling':{const[p,q,r]=[$('triP').value,$('triQ').value,$('triR').value].map(x=>H.parseExpr(x)),layers=H.parseExpr($('triLayers').value);try{const t=H.triangleTiling(tilingInputNumber('triP'),tilingInputNumber('triQ'),tilingInputNumber('triR'),tilingInputNumber('triLayers'));addObject('triangleTiling',{parents:[],p,q,r,layers,colouring:$('triColour').value,draw:$('triDraw').value,shadeABC:$('triSwap').checked});message(t.triangles.length.toLocaleString()+' triangles · '+t.polygons.length.toLocaleString()+' r-polygons.');}catch(e){message(e.message,true);}break;}
 case'coordinateGrid':{const mode=$('gridMode').value;if(mode==='polar'){addCoordinateGrid(mode,[ensurePoint(ev,z)]);}else if(mode==='fermi'){o=requireType(ev,['geodesic']);if(o&&steps.length===1&&steps[0]===o.id){addCoordinateGrid(mode,[o.id]);}else{if(!steps.length){if(!o)return message('Fermi grid: choose an axis geodesic first.',true);steps.push(o.id);message('Choose a base point on the axis, or click it again for the foot from the disk centre.');}else{addCoordinateGrid(mode,[steps[0],ensurePoint(ev,z)]);}}}else{if(!steps.length){const p=ensurePoint(ev,z);if(Math.abs(H.abs(resolve(p).point)-1)>1e-5){steps=[];return message('Horocyclic grid: the ideal point must be on the boundary.',true);}steps.push(p);message('Click a point for the base horocycle, or click the ideal point again for the horocycle through the centre.');}else{const base=ensurePoint(ev,z),basePoint=resolve(base).point;if(base!==steps[0]&&Math.abs(H.abs(basePoint)-1)<1e-5){steps=[];message('The base horocycle must pass through a finite point, not another ideal point.',true);break;}addCoordinateGrid(mode,base===steps[0]?[steps[0]]:[steps[0],base]);}}break;}
 case'generalizedTriangle':{try{const state=gtriToolState();if(!state.pendingPlacement)gtriSolveTool();else gtriPlace({...gtriRead($('gtVariant').value,'gtQ'),solutionIndex:state.solutionIndex},gtriPlacementCursor||z);}catch(e){message(e.message,true);}break;}
 case'fundamental':{
  const opts=domainOptionValues();
  if(opts.preset!=='custom'){
   const made=addObject('fundamental',{parents:[],preset:opts.preset,kind:opts.kind,layers:opts.layers,sideLabels:opts.labels,sideNumbers:domainSourceSideNumbers(opts),genus:opts.genus,regularPreset:opts.regularPreset,triangleFamily:opts.triangleFamily||null,triangleId:opts.triangleId,triangleCentre:opts.triangleCentre,arrowClass:opts.arrowClass,orientation:opts.orientation,p:opts.p,q:opts.q,r:opts.r,generators:opts.saved,style:'construction'});
   if(!made)break;const r=resolve(made.id);message(r.validation?.text||'Domain placed.');break;
  }
  o=requireType(ev,['polygon'],true);const hit=objectById(targetId(ev));if(!o&&hit?.type==='fundamental'){const parent=objectById(hit.parents[0]);if(parent?.type==='polygon')o=parent;}if(!o)return message('Choose a polygon first, or select a preset in Tool options.',true);
  if(opts.kind==='saved'){
   if(!opts.saved.length){message('Choose at least one saved isometry in Tool options.',true);break;}
   addObject('fundamental',{parents:[o.id],preset:'custom',kind:'saved',layers:opts.layers,sideLabels:opts.labels,arrowClass:opts.arrowClass,generators:opts.saved,style:'construction'});break;
  }
  if(opts.kind==='reflection'){
   addObject('fundamental',{parents:[o.id],preset:'custom',kind:'reflection',layers:opts.layers,depth:opts.layers-1,sideLabels:opts.labels,arrowClass:opts.arrowClass,style:'construction'});break;
  }
  const polygon=resolve(o.id),side=domainSideAt(ev,polygon),current=steps.at(-1);
  if(!current||current.kind!=='side'||current.polygon!==o.id){steps=[{kind:'side',polygon:o.id,side}];message(`Side a = ${side+1}; choose its partner side b.`);break;}
  if(current.side===side){message('Choose a different second side.',true);break;}
  const pair=HyperDomain.pairingIsometric(polygon.points,current.side,side,opts.orientation==='reverse'),existing=state.objects.find(x=>x.type==='fundamental'&&x.kind==='surface'&&x.preset==='custom'&&x.parents[0]===o.id),candidate=[...(existing?.sidePairs||[]),pair];
  HyperDomain.makePairs(polygon.points,candidate.map(p=>[p.source,p.target,p.reflected?'reverse':'direct']));
  const stored=candidate.map(p=>({source:p.source,target:p.target,reflected:p.reflected}));
  if(existing){const before=snapshot();existing.sidePairs=stored;existing.layers=opts.layers;existing.sideLabels=opts.labels;existing.arrowClass=opts.arrowClass;commit(before);}else addObject('fundamental',{parents:[o.id],preset:'custom',kind:'surface',layers:opts.layers,sideLabels:opts.labels,arrowClass:opts.arrowClass,sidePairs:stored,style:'construction'});
  steps=[];message(`${candidate.length} pairs; ${polygon.points.length-2*candidate.length} unpaired sides.`);updateCustomGlueStatus();break;
 }
 case'label':{id=targetId(ev);o=objectById(id);if(!o){message('Choose an object to label.',true);return;}const text=prompt('Label (LaTeX-ish):',o.label);if(text!==null){o.label=text;commit();message('Label updated. Choose another object or change tools.');}break;}
 case'delete':{id=targetId(ev);if(o=objectById(id)){deleteSelection(selectionUnits([id]));message('Deleted. Choose another object or change tools.');}else message('Choose an object to delete.',true);break;}
 }}catch(e){steps=[];message(e.message,true);schedule();}
 if(!interactionMessage)toolInstruction(state.objects.length>objectsBeforeAction&&!steps.length?completedToolInstruction():nextToolInstruction());snapPreview=null;snapAttachments=[];hoverCandidate=null;schedule();
}
// A click of the polygon tool: the first vertex again closes the polygon (within the snap tolerance, as in ipe);
// otherwise the vertex is added (a new point, or the existing one the click landed on).
function polygonClick(ev){const z=fromScreen(pointerPos(ev));
 if(steps.length>=3&&nearFirstVertex(ev,z)){finishPolygon();return;}
 const p=ensurePoint(ev,z);if(steps[steps.length-1]!==p)steps.push(p);
 toolInstruction(nextToolInstruction());
 schedule();}
// The first vertex counts as clicked again when the pointer is within the snap tolerance of it (12 px, in disk
// distance: the same tolerance snapping uses).
function nearFirstVertex(ev,z){const first=objectById(steps[0]),r=first&&resolve(first.id);if(!r||!r.point)return false;
 const tol=12/state.view.scale;return H.dist(r.point,z)<=tol||H.abs(H.sub(r.point,z))<=tol;}
function finishPolygon(){if(tool!=='polygon'||usingRegularPolygonTool())return;
 const parents=[...steps].filter((id,i,a)=>a.indexOf(id)===i);
 if(parents.length>=3){addObject('polygon',{parents});steps=[];polyCursor=null;message('Polygon created.');}
 else message('A polygon needs at least three vertices.',true);schedule();}
function cancelPolygon(){if(tool!=='polygon'||usingRegularPolygonTool())return;steps=[];polyCursor=null;message('Polygon cancelled.');schedule();}
function startMeasurementLabelDrag(ev,o){if(tool!=='select'||textEditor||ev.button!==0)return;if(layerLocked(o))return message('Layer is locked.',true);ev.preventDefault();ev.stopPropagation();
 drag={kind:'measurementLabel',id:o.id,start:pointerPos(ev),before:snapshot(),moved:false};selected=new Set([o.id]);$('canvas').setPointerCapture(ev.pointerId);}
function bindMeasurementLabel(div,o){div.addEventListener('pointerdown',ev=>{if(ev.button===0&&ev.detail===2){ev.preventDefault();ev.stopPropagation();resetLabelPositions([o.id]);return;}startMeasurementLabelDrag(ev,o);});
 div.addEventListener('dblclick',ev=>{ev.preventDefault();ev.stopPropagation();resetLabelPositions([o.id]);});
 div.addEventListener('contextmenu',ev=>{ev.preventDefault();ev.stopPropagation();selected=new Set([o.id]);openContextMenu(ev.clientX,ev.clientY,[o.id]);});}
function selectionModifier(ev){return!!(ev.shiftKey||ev.ctrlKey||ev.metaKey);}
function freePointIdsForSelection(id){const sources=selected.has(id)?[...selected]:[id],out=new Set(),seen=new Set();const visit=oid=>{if(seen.has(oid))return;seen.add(oid);const o=objectById(oid);if(!o||o.type==='isometry')return;if(o.type==='point'&&!o.parents.length&&!o.groupId){out.add(oid);return;}for(const parent of o.parents||[])visit(parent);};for(const source of sources)visit(source);return[...out];}
function textTangentAt(o){if(!o||!o.pin||o.pin.kind!=='curve')return null;const r=resolve(o.pin.target),br=r?samplesFor(r)[0]:null;if(!br||br.length<2)return null;const i=Math.max(0,Math.min(br.length-2,Math.round((o.pin.t==null?.5:o.pin.t)*(br.length-1))));return H.unit(H.sub(br[i+1],br[i]));}
function startObjectLabelDrag(ev,o){if(tool!=='select'||textEditor||ev.button!==0)return;if(layerLocked(o))return message('Layer is locked.',true);ev.preventDefault();ev.stopPropagation();ev.labelObjectId=o.id;startDrag(ev);}
function bindObjectLabel(div,o){div.addEventListener('pointerdown',ev=>startObjectLabelDrag(ev,o));div.addEventListener('contextmenu',ev=>{ev.preventDefault();ev.stopPropagation();selected=new Set([o.id]);openContextMenu(ev.clientX,ev.clientY,[o.id]);});}
let planeGestureHintShown=(()=>{try{return localStorage.getItem('hyperfig.planeGestureHintSeen')==='1';}catch(e){return false;}})();
function perhapsShowPlaneGestureHint(){
 if(planeGestureHintShown)return;planeGestureHintShown=true;try{localStorage.setItem('hyperfig.planeGestureHintSeen','1');}catch(e){}passiveMessage('Alt+drag moves the plane hyperbolically');
}
let movePlanePointerId=null;
function beginPlaneDrag(ev){const p=pointerPos(ev);ev.preventDefault();lastPointer=p;stopCentreAnimation();const baseMotion=sceneMotion();autoFit=false;drag={kind:'recentre',start:p,baseMotion,inverse:ISO.inverse(baseMotion),startRaw:sceneInversePoint(rawFromScreen(p)),before:snapshot(),moved:false,rotate:ev.shiftKey};$('canvas').setPointerCapture(ev.pointerId);syncMovePlaneButton();}
function movePlaneCaptureDown(ev){if(!movePlaneActive||ev.button!==0||spaceHeld||textEditor)return;ev.preventDefault();ev.stopPropagation();movePlanePointerId=ev.pointerId;beginPlaneDrag(ev);}
function movePlaneCaptureEnd(ev){if(ev.pointerId!==movePlanePointerId)return;ev.preventDefault();ev.stopPropagation();endDrag(ev);movePlanePointerId=null;syncMovePlaneButton();}
function movePlaneCaptureDoubleClick(ev){if(movePlaneActive&&$('canvasWrap').contains(ev.target)){ev.preventDefault();ev.stopImmediatePropagation();}}
function startDrag(ev){if((tool==='text'&&!spaceHeld)||textEditor)return;if(tool==='select')ev.preventDefault();const p=pointerPos(ev),z=fromScreen(p);lastPointer=p;
 if(ev.altKey&&ev.button===0&&!objectAtScreenPoint(p)){beginPlaneDrag(ev);return;}
 if(ev.button===1||ev.button===2||spaceHeld){if(spaceHeld)spaceDragged=true;hoverCandidate=null;drag={kind:'pan',start:p,view:{...state.view},moved:false};$('canvas').setPointerCapture(ev.pointerId);return;}
 if(tool!=='select')return;
 const labelHandle=ev.target.closest&&ev.target.closest('[data-label-handle]'),labelId=(labelHandle&&labelHandle.dataset.id)||ev.labelObjectId;let id=labelId||pickAtScreenPoint(p),o=objectById(id);
 if(!id){const additive=selectionModifier(ev);drag={kind:'marquee',start:p,current:p,alt:ev.altKey,additive,baseSelection:additive?new Set(selected):new Set(),moved:false};hoverCandidate=null;$('canvas').setPointerCapture(ev.pointerId);schedule();return;}
 if(o&&layerLocked(o))return message('Layer is locked.',true);
 const additive=selectionModifier(ev),wanted=ev.altKey?[id]:selectionUnits([id]),wasSelected=wanted.length>0&&wanted.every(id=>selected.has(id));if(additive){if(!wasSelected)selected=new Set([...selected,...wanted]);}else if(!wasSelected)selected=new Set(wanted);hoverCandidate=null;if(!outermostGroupRoots([id]).length)message('Object selected. Click another object to change the selection, or drag to move it.');const roots=outermostGroupRoots([id]);if(roots.length)message(ev.altKey?'Selected only this member inside '+roots.map(groupName).join(', ')+'. Click without Alt to select the whole group.':'Selected '+roots.map(groupName).join(', ')+'. Alt+click selects only that member.');
 const base={kind:'select',start:p,last:z,before:snapshot(),moved:false,id,clickId:id,additive,wasSelected,initialSelection:wanted,expandGroups:!ev.altKey};
 if(labelId){drag={...base,kind:'label'};$('canvas').setPointerCapture(ev.pointerId);schedule();return;}
 if(o&&o.groupId){const controller=objectById(o.groupId);if(controller){drag={kind:'gtri',id:o.id,start:z,before:snapshot(),moved:false,transform:controller.transform||gtriIdentity(),shift:ev.shiftKey,clickId:id,additive,wasSelected};$('canvas').setPointerCapture(ev.pointerId);schedule();return;}}
 if(o&&o.type==='text'){drag={...base,text:o.id,lastTangent:textTangentAt(o)};$('canvas').setPointerCapture(ev.pointerId);schedule();return;}
 drag={...base,movePoints:freePointIdsForSelection(id)};$('canvas').setPointerCapture(ev.pointerId);schedule();}
function moveDrag(ev){const p=pointerPos(ev);lastPointer=p;const z=fromScreen(p);updateCoords(p,z);
  if(!drag){if(tool==='generalizedTriangle'&&gtriToolState().pendingPlacement){gtriPlacementCursor=z;schedule();}updatePickerHover(p,0,ev);return;}
 if(drag.kind==='recentre'){const q=ISO.apply(drag.inverse,rawFromScreen(p));drag.moved=drag.moved||Math.hypot(p.x-drag.start.x,p.y-drag.start.y)>2;const motion=drag.rotate?ISO.rotation(H.C(),Math.atan2(q.y,q.x)-Math.atan2(drag.startRaw.y,drag.startRaw.x)):diskTranslation(drag.startRaw,q);state.view.motion=ISO.compose(motion,drag.baseMotion);renderCache.clear();schedule();return;}
 if(drag.kind==='marquee'){drag.current=p;drag.moved=drag.moved||Math.hypot(p.x-drag.start.x,p.y-drag.start.y)>2;const inside=marqueeObjects({x:drag.start.x,y:drag.start.y,x2:p.x,y2:p.y},drag.alt);selected=new Set([...drag.baseSelection,...selectionUnits(inside)]);schedule();return;}
 if(drag.kind==='gtri'){const controller=objectById(objectById(drag.id).groupId);if(!controller)return;const base=drag.transform,center=gtriApply(base,H.C());let motion;if(ev.shiftKey){const a=Math.atan2(drag.start.y-center.y,drag.start.x-center.x),b=Math.atan2(z.y-center.y,z.x-center.x);motion=gtriAbout(center,gtriRotate(b-a));}else motion=gtriTranslate(center,z);controller.transform=gtriCompose(motion,base);drag.moved=true;message(ev.shiftKey?'Rotating generalized triangle about its centre. Only the complete construction moves.':'Translating generalized triangle. Shift-drag to rotate; individual vertices are fixed.');schedule();return;}
 if(drag.kind==='measurementLabel'){const o=objectById(drag.id);if(!o)return;o.labelOffset=measurementLabelOffsetFromPoint(o,measureData(o),z);delete o.labelPosition;drag.moved=true;schedule();return;}
 if(drag.kind==='label'){const o=objectById(drag.id),r=o&&resolve(drag.id);if(!o||!r)return;const base=r.point||(r.points&&centroid(r.points));if(!base)return;const s=toScreen(base),dx=p.x-s.x,dy=p.y-s.y;o.labelOffset={angle:Math.atan2(dy,dx),dist:Math.max(6,Math.min(400,Math.hypot(dx,dy)))};drag.moved=true;schedule();return;}
 if(drag.kind==='pan'){autoFit=false;drag.moved=true;perhapsShowPlaneGestureHint();const s=state.view.scale;state.view.cx=drag.view.cx-(p.x-drag.start.x)/s;state.view.cy=drag.view.cy+(p.y-drag.start.y)/s;clampPan();schedule();return;}
 if(drag.text){const o=objectById(drag.text);if(o&&o.type==='text'){const now=textPosition(o),delta=H.sub(z,drag.last),q=H.add(now.point,delta);if(o.pin&&o.pin.kind==='point'){const t=resolve(o.pin.target);if(t&&t.point){const d=H.sub(q,t.point);o.pin.offset={x:d.x,y:d.y};}}else if(o.pin&&o.pin.kind==='curve'){o.pin.offset=(o.pin.offset||0)+H.dot(delta,{x:-o.lastTangent.y,y:o.lastTangent.x});}else{o.x=numberExpr(q.x);o.y=numberExpr(q.y);}drag.last=z;drag.moved=true;schedule();return;}}
 if(drag.id&&drag.movePoints&&drag.movePoints.length){let delta=H.sub(z,drag.last);const clicked=objectById(drag.id);if(clicked&&clicked.type==='point'&&!clicked.parents.length){let q=snapPoint(z,clicked.id).z;if(state.view.model!=='halfplane'&&!clicked.ideal&&H.abs(q)>.999999)q=H.scale(q,.999999/H.abs(q));if(clicked.ideal)q=H.unit(q);delta=H.sub(q,pointValue(clicked));}
  for(const id of drag.movePoints){const point=objectById(id);if(!point)continue;let q=H.add(pointValue(point),delta);if(point.ideal)q=H.unit(q);else if(state.view.model!=='halfplane'&&H.abs(q)>.999999)q=H.scale(q,.999999/H.abs(q));point.x=numberExpr(q.x);point.y=numberExpr(q.y);}drag.last=z;drag.moved=true;refreshMeasurements();schedule();}}
function endDrag(ev){if(!drag)return;const d=drag;drag=null;
 if(d.kind==='recentre'){moveDrag(ev);if(d.moved){suppressRecentreClick=true;commit(d.before);}syncMovePlaneButton();schedule();return;}
 if(d.kind==='marquee'){if(!d.moved)selected=new Set(d.baseSelection);schedule();return;}
 if((d.id||d.kind==='label')&&d.moved)commit(d.before);
 if(d.kind==='select'&&!d.moved){if(d.additive&&d.wasSelected){const next=new Set(selected);for(const id of(d.expandGroups===false?[d.clickId]:selectionUnits([d.clickId])))next.delete(id);selected=next;}else if(!d.additive)selected=new Set(d.initialSelection||(d.expandGroups===false?[d.clickId]:selectionUnits([d.clickId])));}
 schedule();refreshMeasurements();}
function updateCoords(p,z){const m=modelPoint(z);$('coords').textContent=state.view.model==='disk'?`z = (${m.x.toFixed(4)}, ${m.y.toFixed(4)})  |z| = ${H.abs(z).toFixed(4)}`:state.view.model==='klein'?`Klein k = (${m.x.toFixed(4)}, ${m.y.toFixed(4)})  |k| = ${H.abs(m).toFixed(4)}`:state.view.model==='band'?`band u + iv = ${m.x.toFixed(4)} + ${m.y.toFixed(4)}i`:`x + iy = ${m.x.toFixed(4)} + ${m.y.toFixed(4)}i`;}
function fitScale(){return Math.min(size().w,size().h)*.43;}
function clampPan(){const s=state.view.scale,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));if(!Number.isFinite(s)||s<=0)return;
 const[xmin,xmax]=viewScrollLimits('x'),[ymin,ymax]=viewScrollLimits('y');state.view.cx=clamp(state.view.cx,xmin,xmax);state.view.cy=clamp(state.view.cy,ymin,ymax);}
function syncRecentre(){const btn=$('recentreBtn');if(!btn)return;const {w,h}=size(),s=state.view.scale;let offscreen=false;if(state.view.model==='disk'||state.view.model==='klein'){const c=boundaryOriginScreen();offscreen=c.x-s<0||c.x+s>w||c.y-s<0||c.y+s>h;}else if(state.view.model==='halfplane'){const y=toScreen(H.fromUhp(H.C(0,0))).y;offscreen=y<0||y>h;}else{const a=toScreen(H.fromBand(H.C(0,-Math.PI/2))).y,b=toScreen(H.fromBand(H.C(0,Math.PI/2))).y;offscreen=Math.min(a,b)<0||Math.max(a,b)>h;}
 const changed=!fittedView||fittedView.model!==state.view.model||Math.abs(fittedView.scale-s)>Math.max(.01,s*.002)||Math.abs(fittedView.cx-state.view.cx)>.0001||Math.abs(fittedView.cy-state.view.cy)>.0001;btn.hidden=!(offscreen||changed);}
function zoomView(factor){
 autoFit=false;const before=state.view.scale,base=fitScale();state.view.scale=Math.max(base*.25,Math.min(base*40,before*factor));clampPan();schedule();return state.view.scale;
}
function viewScrollLimits(axis){
 const {w,h}=size(),s=state.view.scale;
 if(axis==='x')return state.view.model==='disk'||state.view.model==='klein'?[-w/(2*s)-.65,w/(2*s)+.65]:[-2*w/s,2*w/s];
 if(state.view.model==='disk'||state.view.model==='klein')return[-h/(2*s)-.65,h/(2*s)+.65];
 if(state.view.model==='halfplane')return[-.35*h/s,.35*h/s];
 return[-Math.PI/2-.35*h/s,Math.PI/2+.35*h/s];
}
function syncViewScrollbars(){for(const axis of['x','y']){const input=$('viewScroll'+axis.toUpperCase()+'Input');if(!input)continue;const[min,max]=viewScrollLimits(axis),value=axis==='x'?state.view.cx:state.view.cy,portion=Math.max(0,Math.min(1,(value-min)/Math.max(1e-20,max-min)));input.value=String(Math.round(1000*portion));if(input.parentElement)input.parentElement.style.setProperty('--thumb-position',portion*100+'%');}}
function scrollViewFromInput(axis){
 autoFit=false;const input=$('viewScroll'+axis.toUpperCase()+'Input');if(!input)return;const[min,max]=viewScrollLimits(axis),value=min+(max-min)*Number(input.value)/1000;if(axis==='x')state.view.cx=Number(input.value)===500?0:value;else state.view.cy=Number(input.value)===500?0:value;clampPan();syncViewScrollbars();schedule();
}
function initViewScrollbar(axis){const input=$('viewScroll'+axis.toUpperCase()+'Input');if(!input)return;
 input.addEventListener('input',()=>scrollViewFromInput(axis));
 input.addEventListener('keydown',ev=>{
  const horizontal=axis==='x';let delta=null;
  if(ev.key==='Home')delta=-Number(input.value);if(ev.key==='End')delta=1000-Number(input.value);
  if(ev.key==='ArrowRight')delta=1;if(ev.key==='ArrowLeft')delta=-1;if(horizontal&&ev.key==='ArrowDown')delta=1;if(horizontal&&ev.key==='ArrowUp')delta=-1;
  if(!horizontal&&ev.key==='ArrowDown')delta=1;if(!horizontal&&ev.key==='ArrowUp')delta=-1;
  if(ev.key==='PageDown')delta=100;if(ev.key==='PageUp')delta=-100;
  if(delta===null)return;ev.preventDefault();ev.stopPropagation();input.value=String(Math.max(0,Math.min(1000,Number(input.value)+delta)));scrollViewFromInput(axis);
 });
}
function modelOverlapsViewport(){const {w,h}=size();if(state.view.model==='disk'||state.view.model==='klein'){const c=boundaryOriginScreen(),r=state.view.scale;return c.x+r>0&&c.x-r<w&&c.y+r>0&&c.y-r<h;}if(state.view.model==='halfplane'){const y=toScreen(H.fromUhp(H.C(0,0))).y;return y>0&&y<h;}const a=toScreen(H.fromBand(H.C(0,-Math.PI/2))).y,b=toScreen(H.fromBand(H.C(0,Math.PI/2))).y;return Math.max(a,b)>0&&Math.min(a,b)<h;}
function wheel(ev){ev.preventDefault();autoFit=false;const unit=ev.deltaMode===1?16:ev.deltaMode===2?size().h:1,small=value=>Math.sign(value)*Math.min(Math.abs(value),56),dx=small((ev.deltaX||0)*unit),dy=small((ev.deltaY||0)*unit),p=pointerPos(ev),{w,h}=size();
 if(ev.ctrlKey||ev.metaKey){const before=state.view.scale,factor=Math.exp(-dy*.0008),base=fitScale(),after=Math.max(base*.25,Math.min(base*40,before*factor)),world=H.C((p.x-w/2)/before+state.view.cx,(h/2-p.y)/before+state.view.cy);state.view.scale=after;state.view.cx=world.x-(p.x-w/2)/after;state.view.cy=world.y-(h/2-p.y)/after;}
 else{const sx=ev.shiftKey&&!dx?dy:dx,sy=ev.shiftKey?0:dy;state.view.cx-=sx/state.view.scale;state.view.cy-=sy/state.view.scale;}
 if(!(ev.ctrlKey||ev.metaKey)||!modelOverlapsViewport())clampPan();schedule();}
// A label's content for TeX: $...$ when it has it; else a bare control word (\alpha) is a formula; else a short, simple
// label (A_1, D') reads as maths, as it always has; anything else with spaces or punctuation is text.
function labelItemsFor(o,r,model){if(!o.label||o.type==='measure'||o.type==='gtri'||o.type==='isometry')return[];const lp=labelPoint(r);if(!lp)return[];const off=objectLabelOffset(o),styleName=o.style&&o.style!=='main'?o.style:'label';return[{id:o.id+'-label',comment:`${o.label} label (${off.angle.toFixed(4)} rad, ${off.dist.toFixed(2)} px)`,kind:'label',point:model==='disk'?lp:model==='klein'?H.klein(lp):model==='band'?H.band(lp):H.uhp(lp),text:texLabelTikz(o.label),styleName,override:o.override?{...o.override}:undefined,style:styleName,...tikzLabelPlacement(off,model)}];}
function polygonExportFill(o){const paint=objectPaint(o,'light');return {filled:paint.fill!=='none',fillOpacity:paint['fill-opacity']??.09};}
function triangleTilingResult(o){
 const domain=o.clipId&&objectById(o.clipId),p=objectNumber(o.p),q=objectNumber(o.q),r=objectNumber(o.r),tiling=o.triangleActionId?HyperTriangle.kernelTiling(o.triangleActionId,objectNumber(o.layers)):H.triangleTiling(p,q,r,objectNumber(o.layers));if(!o.triangleActionId)return tiling;
 const action=HyperTriangle.recordOf(o.triangleActionId),shift=HyperTriangle.triangleGeometryGlobal(action,domain?.triangleCentre||'r'),map=z=>ISO.apply(shift,z);
 return{...tiling,triangles:tiling.triangles.map(t=>({...t,points:t.points.map(map)})),polygons:tiling.polygons.map(t=>({...t,points:t.points.map(map),center:t.center&&map(t.center)})),triangleLayers:tiling.triangleLayers?.map(layer=>layer.map(t=>({...t,points:t.points.map(map)}))),polygonLayers:tiling.polygonLayers?.map(layer=>layer.map(t=>({...t,points:t.points.map(map),center:t.center&&map(t.center)})))};
}
function createTriangleActionTiling(surfaceId,aliasId){
 const surface=objectById(surfaceId);if(!surface||surface.type!=='fundamental')return null;const base=resolve(surface.id),actions=triangleActionsFor(surface),action=actions.find(a=>a.label===aliasId)||actions[0];if(!action)return null;
 const before=snapshot(),domain=newObject('fundamental',{parents:[],preset:'triangleSurface',kind:'surface',layers:1,sideLabels:'none',style:'construction',triangleId:surface.triangleId||base.action?.parentLabel||base.action?.label,triangleActionId:action.label,triangleCentre:surface.triangleCentre||'r',triangleFamily:surface.triangleFamily||null}),[p,q,r]=action.signature,tiling=newObject('triangleTiling',{parents:[],p,q,r,layers:1,clipId:domain.id,draw:'triangles',colouring:'checkerboard',style:'construction',triangleActionId:action.label});selected=new Set([tiling.id]);commit(before);message(`${action.label}: (${p},${q},${r}) kernel tiling layers based at its Dirichlet domain.`);return tiling;
}
function triangleTilingExportItems(o,r,model){const out=[],draw=r.draw||'triangles',colouring=r.colouring||'checkerboard',clipPoints=clipDomainFor(o);
 const add=(tile,index,kind,role,style)=>{const sides=tilingSides(tile.points||tile,model),spec=role==='first'?tilingFirstFill(o,'light',style):role==='second'?tilingSecondFill(o,'light'):null;out.push({id:o.id+'-'+kind+'-'+index,comment:o.id+' '+kind+' '+(index+1),kind:'tilePolygon',sides,clipPoints,points:sides.flatMap(s=>s.points||[s.a,s.b]),styleName:style,override:o.override?{...o.override}:undefined,filled:!!spec,fillColor:spec?.color,fillOpacity:spec?.opacity??.16,fillExact:true,tilingFill:role});};
 const outline=(tiles,kind,style)=>{for(const [i,s]of tilingUniqueSides(tiles,model).entries())out.push({...s,id:o.id+'-'+kind+'-edge-'+i,comment:o.id+' '+kind+' unique edge '+(i+1),styleName:style,clipPoints,override:o.override?{...o.override}:undefined,points:s.points||[s.a,s.b]});};
 const role=first=>colouring!=='checkerboard'?'none':r.shadeABC?(first?'second':'first'):(first?'first':'second');
 if(draw!=='polygons'){const style=draw==='both'?'construction':o.style;let i=0;for(const tile of r.tiling.triangles)add(tile,i++,'triangle',role(tile.shaded),style);outline(r.tiling.triangles,'triangle',style);}
 if(draw!=='triangles'){const colours=colouring==='checkerboard'?H.bipartiteTileColours(r.tiling.polygons.map(x=>x.points)):null;let i=0;for(const tile of r.tiling.polygons)add(tile,i++,'polygon',colours?role(colours[i]):'none',o.style);outline(r.tiling.polygons,'polygon',o.style);}
 return out;
}
function circularExportItem(base,branch,model){const points=branch.filter(z=>z&&Number.isFinite(z.x)&&Number.isFinite(z.y)).map(chartPoint).filter(q=>Number.isFinite(q.x)&&Number.isFinite(q.y)&&H.abs(q)<99&&(model!=='halfplane'||q.y>=-1e-9)),side=H.circularArcFromPoints(points);if(side&&Number.isFinite(side.radius||1)&&Math.abs(side.radius||0)<50)return{...base,...side,points};return{...base,kind:'path',points};}
function coordinateGridExportItems(o,r,model){const out=[];for(const item of r.items){const styleName=item.base&&r.showAxis?'main':o.style||'construction',base={id:o.id+'-'+item.kind+'-'+out.length,comment:o.label+' / '+o.id+' / '+item.kind,styleName,clipPoints:clipDomainFor(o),groups:groupAncestry(o.id),override:o.override?{...o.override}:undefined};if(item.kind==='geodesic'&&(model==='disk'||model==='klein')){out.push({...base,kind:'geodesic',geo:item.geo});continue;}if(model==='disk'){if(item.kind==='circle'){out.push({...base,kind:'circle',center:item.center,radiusTex:item.radius.toFixed(8),radiusPGF:item.radius.toFixed(8)});continue;}if(item.kind==='hypercycle'){out.push({...base,kind:'hypercycle',circles:[item.circle]});continue;}const h=item.horocycle,point=H.sub(h.center,H.scale(H.unit(h.xi),h.radius));out.push({...base,kind:'horocycle',xi:h.xi,point});continue;}const M=model==='klein'?H.klein:model==='band'?H.band:H.uhp;if(model==='halfplane')out.push(circularExportItem(base,gridItemSamples(item),model));else out.push({...base,kind:'path',points:gridItemSamples(item).map(M)});}return out;}
