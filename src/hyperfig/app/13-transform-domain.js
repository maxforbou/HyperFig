function objectNumber(x){return typeof x==='number'?x:val(x);}
function transformFunction(o){if(o.isometryId||(o.parents[1]&&objectById(o.parents[1])?.type==='isometry')){const id=o.isometryId||o.parents[1],t=resolve(id).transform,n=o.power||1;return z=>ISO.apply(ISO.power(t,n),z);}if(o.mode==='reflect'){const g=resolve(o.parents[1]).geo;return z=>H.reflectPoint(z,g);}if(o.mode==='rotate'){const a=resolve(o.parents[1]).point,t=val(o.angle);return z=>H.rotatePoint(z,a,t);}const g=resolve(o.parents[1]).geo,d=val(o.distance);return z=>H.translatePoint(z,g,d);}
function transformResult(r,tr){if(!r)return null;
 if(r.kind==='arc'||r.kind==='segment'||r.kind==='ray')return{...r,points:r.points.map(tr),from:r.from&&tr(r.from),to:r.to&&tr(r.to),geo:r.geo&&transformResult({geo:r.geo},tr).geo};
 if(r.kind==='measure'){const d=r.data||{};return{...r,point:tr(r.point),data:{...d,path:d.path&&d.path.map(tr),arc:d.arc&&d.arc.map(branch=>branch.map(tr)),segment:d.segment&&d.segment.map(tr),perp:d.perp&&d.perp.map(tr),segments:d.segments&&d.segments.map(s=>s.map(tr)),points:d.points&&d.points.map(tr),anchor:d.anchor&&tr(d.anchor),at:d.at&&tr(d.at)}};}
 if(r.kind==='commonPerp'){const q=r.geodesic&&transformResult({geo:r.geodesic},tr).geo;return{...r,geodesic:q,feet:r.feet&&r.feet.map(tr)};}
 if(r.tiling)return{...r,tiling:{...r.tiling,triangles:r.tiling.triangles.map(t=>({...t,points:t.points.map(tr),center:t.center&&tr(t.center)})),polygons:r.tiling.polygons.map(t=>({...t,points:t.points.map(tr),center:t.center&&tr(t.center)}))}};
 if(r.tessellation)return{...r,tessellation:{...r.tessellation,polygons:r.tessellation.polygons.map(poly=>poly.map(tr))}};
 if(r.point)return{...r,point:tr(r.point)};
 if(r.geo){const g=r.geo,a=tr(g.endpoints[0]),b=tr(g.endpoints[1]);return{...r,geo:H.geodesicFromPoints(a,b),from:r.from&&tr(r.from),to:r.to&&tr(r.to)};}
 if(r.points)return{...r,points:r.points.map(tr)};
 if(r.circle){const e=r.circle,a=tr(H.add(e.center,H.C(e.radius,0))),b=tr(H.add(e.center,H.C(0,e.radius))),c=tr(H.sub(e.center,H.C(e.radius,0))),cc=H.circumcircle(a,b,c);return{...r,kind:'path',points:H.sampleCircle(cc.center,cc.radius)};}
 const branches=samplesFor(r);if(branches.length)return{...r,kind:'paths',branches:branches.map(s=>s.map(tr))};return r;
}
function primeLabel(label,n=1){if(!label)return'';const marks=['','′','″','‴'];return label+(n<=3?marks[n]:'_'+n);}
function linkedImage(src,isoId,n){return newObject('image',{parents:[src.id,isoId],isometryId:isoId,power:n,sourceType:src.type,label:primeLabel(src.label,n),style:src.style,override:src.override?JSON.parse(JSON.stringify(src.override)):undefined,visible:src.visible,layer:src.layer,show:src.show,annotateName:src.annotateName,gtriName:src.gtriName,gtriValue:src.gtriValue});}
function applySourceIds(ids){const out=[];for(const id of selectionUnits(ids)){const o=objectById(id);if(!o||o.type==='isometry')continue;if(o.type==='gtri'){for(const child of state.objects)if(child.groupId===o.id)out.push(child.id);}else out.push(id);}return[...new Set(out)];}
function applySelection(ids,isoId,action='copy',copies=1,before=snapshot()){
 copies=Math.max(1,Math.floor(Number(copies)||1));if(action!=='move')action='copy';const sources=applySourceIds(ids).map(objectById).filter(Boolean);if(!sources.length)throw Error('Select at least one drawable object');const made=[];
 if(action==='copy')for(let n=1;n<=copies;n++)for(const src of sources)made.push(linkedImage(src,isoId,n).id);
 else{const constrained=[];for(let i=0;i<sources.length;i++){const src=sources[i],free=src.type==='point'&&!src.parents.length&&!src.groupId||src.type==='text'&&!src.parents.length&&!src.pin;if(!free){constrained.push(src.label||src.id);continue;}const transformed=ISO.apply(ISO.power(resolve(isoId).transform,copies),resolve(src.id).point);src.x=numberExpr(transformed.x);src.y=numberExpr(transformed.y);made.push(src.id);}if(constrained.length)message('Move changed free objects only; constrained objects were left alone: '+constrained.join(', '),true);}
 selected=new Set(made);commit(before);if(action==='copy')message(`${made.length} linked image${made.length===1?'':'s'} created (${copies} ${copies===1?'copy':'copies'}).`);return made;
}
function detachImages(ids,before=snapshot(),record=true){const images=ids.map(objectById).filter(o=>o&&o.type==='image');if(!images.length)throw Error('Select linked images to detach');const made=[];
 for(const image of images){const r=resolve(image.id),common={parents:[],label:image.label,style:image.style,override:image.override?JSON.parse(JSON.stringify(image.override)):undefined,visible:image.visible,layer:image.layer,show:image.show,annotateName:image.annotateName,gtriName:image.gtriName,gtriValue:image.gtriValue};let o;
  if(r.kind==='point')o=newObject('point',{...common,staticPoint:r.point,x:numberExpr(r.point.x),y:numberExpr(r.point.y),ideal:image.ideal});
  else if(r.kind==='geodesic')o=newObject('geodesic',{...common,staticGeo:r.geo});
  else o=newObject('freeGeometry',{...common,staticResult:JSON.parse(JSON.stringify(r))});made.push(o.id);
 }
 selected=new Set(made);if(record){commit(before);message(`${made.length} image${made.length===1?'':'s'} detached: independent geometry, no isometry link.`);}return made;
}
// ---- Round 63: step-built saved isometries, their panel, selector and selection-only previews. ----
const ISO_CREATOR_META={
 reflect:{label:'Reflection',icon:'↔',steps:['Choose a geodesic, or the first of two axis points','Choose the second axis point']},
 rotate:{label:'Rotation',icon:'↻',steps:['Choose the centre','Choose a point, or enter an angle and Save','Choose its image']},
 translate:{label:'Translation',icon:'→',steps:['Choose two axis points, or an axis geodesic','Choose Q for d(P,Q), or enter a signed distance']},
 glide:{label:'Glide reflection',icon:'⇢',steps:['Choose two axis points, or an axis geodesic','Choose Q for d(P,Q), or enter a signed distance']},
 parabolic:{label:'Parabolic',icon:'∞',steps:['Choose the ideal fixed point','Choose a finite point, or enter t and Save','Choose its image; it is projected to the horocycle']},
 pair:{label:'A,B ↦ A′,B′',icon:'↦',steps:['Choose A','Choose B','Choose A′','Choose B′']},
 compose:{label:'Composition',icon:'∘',steps:['Choose saved isometries in composition order, then Done']},
 inverse:{label:'Inverse',icon:'⁻¹',steps:['Choose one saved isometry']},
 matrix:{label:'Matrix',icon:'▦',steps:['Enter and validate a half-plane SL(2,R) or disk PSL(2,C) matrix']}
};
let isoCreator=null,isoApplyId=null,isoApplyAction='copy',isoTransformPreviewId=null;
function expressionText(e,fallback=''){return e==null?fallback:H.isNumericExpr(e)?String(Number(e.v)):H.pretty(e);}
function beginIsometryCreator(mode='reflect',editId=null){
 const old=editId&&objectById(editId);if(old&&old.type!=='isometry')return;
 isoCreator={mode:ISO_CREATOR_META[mode]?mode:'reflect',refs:old?[...old.parents]:[],editId,before:snapshot(),components:old?[...(old.components||[])]:[],name:old?old.label:autoIsometryName(mode),param:'1',useTyped:false,reflected:!!old?.reflected,chart:old?.matrixChart||'uhp',matrix:old?.matrix?old.matrix.map(r=>r.map(x=>expressionText(x))):[['1','0'],['0','1']],matrixImag:old?.matrixImag?old.matrixImag.map(r=>r.map(x=>expressionText(x,'0'))):[['0','0'],['0','0']],notice:'',error:''};
 if(old?.mode==='rotate')isoCreator.param=expressionText(old.angle,'pi/3');else if(old?.mode==='parabolic')isoCreator.param=expressionText(old.t,'1');else if(old)isoCreator.param=expressionText(old.distance,'1');
 setTool('newIsometry');refreshIsometryCreatorUI();
}
function isometryCreatorPointTypes(){return['rotate','parabolic','pair'].includes(isoCreator?.mode);}
function isometryCreatorCandidateAllowed(id){const c=isoCreator,o=objectById(id);if(!c||!o)return false;
 if(c.mode==='compose'||c.mode==='inverse')return o.type==='isometry'&&o.id!==c.editId;
 if(['reflect','translate','glide'].includes(c.mode)&&!c.refs.length)return o.type==='point'||o.type==='geodesic';
 if(c.mode==='reflect')return o.type==='point';
 if(c.mode==='translate'||c.mode==='glide')return c.refs.length&&objectById(c.refs[0])?.type==='point'&&o.type==='point';
 if(c.mode==='parabolic'&&!c.refs.length)return o.type==='point'&&!!o.ideal;
 return isometryCreatorPointTypes()&&o.type==='point';
}
function isometryCreatorAxis(c){const first=objectById(c.refs[0]);if(first?.type==='geodesic')return first.id;if(c.refs.length>=2&&c.refs.every(id=>objectById(id)?.type==='point'))return newObject('geodesic',{parents:[...c.refs],style:'construction',label:''}).id;throw Error('Choose an axis geodesic or two axis points');}
function isometryCreatorProps(validate=true){const c=isoCreator;if(!c)throw Error('No isometry is being edited');const props={mode:c.mode,parents:[],label:c.name.trim()||autoIsometryName(c.mode,c.editId),reflected:c.reflected};
 if(c.mode==='reflect')props.parents=[isometryCreatorAxis(c)];
 else if(c.mode==='rotate'){
  if(c.refs.length<1)throw Error('Choose the rotation centre');props.parents=[...c.refs];
  if(c.refs.length>=3&&!c.useTyped)props.angle=H.Num(rotationAngleFromPoints(resolve(c.refs[0]).point,resolve(c.refs[1]).point,resolve(c.refs[2]).point));
  else{props.parents=c.refs.slice(0,1);props.angle=parseAngleExpr(c.param);}
 }else if(c.mode==='translate'||c.mode==='glide'){
  const axis=isometryCreatorAxis(c),first=objectById(c.refs[0]);props.parents=[axis];props.distance=H.parseExpr(c.param);
  if(first?.type==='point'){if(c.refs.length<2)throw Error('Choose Q on the axis');props.parents=[axis,...c.refs];props.distance=H.Num(signedAxisDistance(resolve(axis).geo,resolve(c.refs[0]).point,resolve(c.refs[1]).point));}
 }else if(c.mode==='parabolic'){
  if(!c.refs.length)throw Error('Choose the ideal fixed point');props.parents=[...c.refs];props.t=H.parseExpr(c.param);
  if(c.refs.length>=3&&!c.useTyped){const data=parabolicMapData(...c.refs.map(id=>resolve(id).point));props.t=H.Num(data.t);c.notice=data.projected?'The target was off the horocycle; its projection onto the horocycle is used.':'The target lies on the horocycle.';}
  else props.parents=c.refs.slice(0,1);
 }else if(c.mode==='pair'){
  if(c.refs.length!==4)throw Error('Choose A, B, A′ and B′');props.parents=[...c.refs];const [A,B,A1,B1]=props.parents.map(id=>resolve(id).point),mismatch=Math.abs(H.dist(A,B)-H.dist(A1,B1));if(mismatch>1e-9)throw Error(`Distance mismatch: |d(A,B) − d(A′,B′)| = ${mismatch.toPrecision(4)} > 10⁻⁹`);
 }else if(c.mode==='compose'){
  if(!c.components.length)throw Error('Choose at least one saved isometry');props.components=[...c.components];
 }else if(c.mode==='inverse'){
  if(c.refs.length!==1)throw Error('Choose one saved isometry');props.parents=[...c.refs];
 }else if(c.mode==='matrix'){
  props.matrixChart=c.chart;props.matrix=c.matrix.map(row=>row.map(x=>H.parseExpr(x)));if(c.chart==='disk')props.matrixImag=c.matrixImag.map(row=>row.map(x=>H.parseExpr(x)));
 }
 if(validate)isometryTransform(props,new Set());return props;
}
function saveIsometryCreator(){const c=isoCreator;if(!c)return false;try{const props=isometryCreatorProps(),before=c.before,editing=c.editId&&objectById(c.editId);let o;
 if(editing){for(const key of['parents','components','angle','distance','t','matrix','matrixImag','matrixChart','reflected'])delete editing[key];Object.assign(editing,props);o=editing;}else o=newObject('isometry',props);
 const notice=c.notice;selected=new Set([o.id]);isoCreator=null;commit(before);setTool('select');showTab('isometries');message((editing?'Updated ':'Saved ')+o.label+(notice?' — '+notice:'.'));return o;
 }catch(e){c.error=e.message;refreshIsometryCreatorUI();message(e.message,true);return null;}}
function isometryCreatorReady(){const c=isoCreator;if(!c)return false;try{switch(c.mode){case'reflect':return c.refs.length===1&&objectById(c.refs[0])?.type==='geodesic'||c.refs.length===2;case'rotate':return c.refs.length>=1;case'translate':case'glide':return c.refs.length&&(objectById(c.refs[0])?.type==='geodesic'||c.refs.length===2);case'parabolic':return c.refs.length>=1;case'pair':return c.refs.length===4;case'compose':return c.components.length>0;case'inverse':return c.refs.length===1;case'matrix':return true;default:return false;}}catch(e){return false;}}
function isometryCreatorClick(ev){const c=isoCreator;if(!c||['compose','inverse','matrix'].includes(c.mode))return;
 const z=fromScreen(pointerPos(ev)),picked=objectById(pickAtScreenPoint(pointerPos(ev)));c.error='';
 try{
  if(picked&&isometryCreatorCandidateAllowed(picked.id)&&['reflect','translate','glide'].includes(c.mode)&&!c.refs.length&&picked.type==='geodesic')c.refs.push(picked.id);
  else{if(!isometryCreatorPointTypes()&&!['reflect','translate','glide'].includes(c.mode))return message('Choose the requested reference.',true);const id=ensurePoint(ev,z);if(!isometryCreatorCandidateAllowed(id))return message(c.mode==='parabolic'&&!c.refs.length?'The fixed point must be ideal.':'Choose the requested point.',true);c.refs.push(id);}
  const first=objectById(c.refs[0]);let complete=c.mode==='reflect'&&isometryCreatorReady()||c.mode==='pair'&&c.refs.length===4;
  if(c.mode==='rotate')complete=c.refs.length>=3&&!c.useTyped||c.refs.length===1&&c.useTyped;
  if(c.mode==='parabolic')complete=c.refs.length>=3&&!c.useTyped||c.refs.length===1&&c.useTyped;
  if(c.mode==='translate'||c.mode==='glide')complete=first?.type==='point'?c.refs.length===2:c.refs.length===1&&c.useTyped;
  if(complete)saveIsometryCreator();else refreshIsometryCreatorUI();
 }catch(e){c.error=e.message;refreshIsometryCreatorUI();message(e.message,true);}schedule();
}
function refreshIsometryCreatorUI(){const c=isoCreator;if(!c||!$('isoCreatorTypes'))return;
 const types=$('isoCreatorTypes');types.replaceChildren();for(const[mode,meta]of Object.entries(ISO_CREATOR_META)){const b=document.createElement('button');b.type='button';b.className='iso-type'+(mode===c.mode?' active':'');b.dataset.isoMode=mode;b.title=meta.label;b.setAttribute('aria-label',meta.label);b.setAttribute('aria-pressed',String(mode===c.mode));b.innerHTML=`<svg viewBox="0 0 20 20" aria-hidden="true"><text x="10" y="14" text-anchor="middle" font-size="13" fill="currentColor">${meta.icon}</text></svg>`;b.onclick=()=>{const edit=c.editId;beginIsometryCreator(mode,edit&&objectById(edit)?.mode===mode?edit:null);};types.appendChild(b);}
 const meta=ISO_CREATOR_META[c.mode],at=Math.min(c.refs.length,meta.steps.length-1);$('isoCreatorPrompt').textContent=meta.steps[at];const dots=$('isoCreatorDots');dots.replaceChildren();for(let i=0;i<meta.steps.length;i++){const d=document.createElement('i');d.className=i<c.refs.length?'done':i===at?'current':'';dots.appendChild(d);}
 const fields=$('isoCreatorFields');fields.replaceChildren();const addLabel=(text,input)=>{const l=document.createElement('label');l.append(document.createTextNode(text),input);fields.appendChild(l);return input;},input=(id,value,oninput,width)=>{const e=document.createElement('input');e.id=id;e.value=value;e.spellcheck=false;if(width)e.style.width=width+'px';e.oninput=()=>oninput(e.value);return e;};
 addLabel('Name',input('isoCreatorName',c.name,v=>c.name=v,72));
 if(['rotate','translate','glide','parabolic'].includes(c.mode))addLabel(c.mode==='rotate'?'or angle':c.mode==='parabolic'?'or t':'signed distance',input('isoCreatorParam',c.param,v=>{c.param=v;c.useTyped=true;},90));
 if(c.mode==='pair'){const cb=document.createElement('input');cb.type='checkbox';cb.id='isoCreatorReflected';cb.checked=c.reflected;cb.onchange=()=>c.reflected=cb.checked;addLabel('reflected',cb);}
 if(c.mode==='compose'||c.mode==='inverse'){
  const host=document.createElement('span');host.id=c.mode==='compose'?'isoCreatorComponents':'isoCreatorInverse';host.className='iso-saved';for(const o of state.objects.filter(o=>o.type==='isometry'&&o.id!==c.editId)){const b=document.createElement('button');b.type='button';const selectedId=c.mode==='compose'?c.components.includes(o.id):c.refs[0]===o.id;b.className='iso-choice'+(selectedId?' active':'');b.dataset.isoReference=o.id;b.textContent=o.label;b.setAttribute('aria-pressed',String(selectedId));b.onmouseenter=()=>previewSavedIsometry(o.id);b.onmouseleave=clearTransformPreview;b.onclick=()=>{if(c.mode==='compose'){const i=c.components.indexOf(o.id);if(i>=0)c.components.splice(i,1);else c.components.push(o.id);}else c.refs=c.refs[0]===o.id?[]:[o.id];refreshIsometryCreatorUI();};host.appendChild(b);}fields.appendChild(host);
 }
 if(c.mode==='matrix'){
  const chart=document.createElement('select');chart.id='isoMatrixChart';for(const[value,text]of[['uhp','SL(2,R) half-plane'],['disk','PSL(2,C) disk']]){const op=document.createElement('option');op.value=value;op.textContent=text;chart.appendChild(op);}chart.value=c.chart;chart.onchange=()=>{c.chart=chart.value;refreshIsometryCreatorUI();};addLabel('chart',chart);
  const grid=document.createElement('span');grid.className='iso-matrix-fields';for(let i=0;i<4;i++){const disk=c.chart==='disk',re=!disk||i%2===0,row=disk?0:Math.floor(i/2),col=disk?Math.floor(i/2):i%2,source=re?c.matrix:c.matrixImag,value=source[row][col],id='isoCreatorM'+i;grid.appendChild(input(id,value,v=>source[row][col]=v,52));const el=grid.lastChild,name=col?'b':'a';el.title=(re?'Real ':'Imaginary ')+name+(disk?'':' '+row+','+col);el.setAttribute('aria-label',el.title);}fields.appendChild(grid);
  const cb=document.createElement('input');cb.type='checkbox';cb.checked=c.reflected;cb.onchange=()=>c.reflected=cb.checked;addLabel('conjugated',cb);
 }
 toolInstruction(c.error||meta.steps[at],!!c.error);$('isoCreatorBack').disabled=!c.refs.length&&!c.components.length;$('isoCreatorSave').disabled=!isometryCreatorReady();$('isoCreatorSave').textContent=c.mode==='compose'?'Done':c.editId?'Save changes':'Save';$('isoCreatorError').textContent=c.error||c.notice;$('isoCreatorError').removeAttribute('data-error');if(c.error)$('isoCreatorError').dataset.error='true';
}
function isometryCreatorBack(){const c=isoCreator;if(!c)return;if(c.mode==='compose')c.components.pop();else c.refs.pop();c.error='';c.useTyped=false;refreshIsometryCreatorUI();schedule();}
function previewSavedIsometry(id){isoTransformPreviewId=id;renderSelectionHighlights();}
function clearTransformPreview(){isoTransformPreviewId=null;renderSelectionHighlights();}
function isometryDescription(o){let data='';try{if(o.mode==='rotate')data=o.parents.length>=3?isoObjectName(objectById(o.parents[1]))+' ↦ '+isoObjectName(objectById(o.parents[2])):formatAngle(val(o.angle),state.decimals,state.angleUnit).text;else if(o.mode==='translate'||o.mode==='glide')data=(o.parents.length>=3?fmt(signedAxisDistance(resolve(o.parents[0]).geo,resolve(o.parents[1]).point,resolve(o.parents[2]).point)):H.pretty(o.distance))+' along '+isoObjectName(objectById(o.parents[0]));else if(o.mode==='parabolic')data='fixed '+isoObjectName(objectById(o.parents[0]))+'; t = '+(o.parents.length>=3?fmt(parabolicMapData(...o.parents.map(id=>resolve(id).point)).t):H.pretty(o.t));else if(o.mode==='compose')data=(o.components||[]).map(id=>objectById(id)?.label||id).join(' ∘ ');else if(o.mode==='matrix')data=o.matrixChart==='disk'?'disk SU(1,1) / PSL(2,C)':'half-plane SL(2,R) / PGL(2,R)';else data=o.parents.map(id=>isoObjectName(objectById(id))).join(', ');
 const r=resolve(o.id);if(r?.kind==='error')return data+'; '+r.error;const info=ISO.info(r.transform);return(data?data+'; ':'')+info.kind+', trace '+fmt(info.trace);
 }catch(e){return e.message;}}
function isometryDeletionClosure(id){const defs=new Set([id]);let changed=true;while(changed){changed=false;for(const o of state.objects)if(o.type==='isometry'&&!defs.has(o.id)&&(o.parents.some(p=>defs.has(p))||(o.components||[]).some(p=>defs.has(p)))){defs.add(o.id);changed=true;}}const images=state.objects.filter(o=>o.type==='image'&&defs.has(o.isometryId||o.parents[1])).map(o=>o.id);return{defs,images};}
function deleteSavedIsometry(id){const o=objectById(id);if(!o)return;const{defs,images}=isometryDeletionClosure(id);if(images.length&&!confirm(`${images.length} linked image${images.length===1?'':'s'} depend on ${o.label}. Detach them and delete the isometry? Cancel keeps everything.`))return;
 const before=snapshot();try{if(images.length)detachImages(images,before,false);for(const def of defs)deleteObject(def);commit(before);message(`Deleted ${o.label}${images.length?' and detached '+images.length+' linked image'+(images.length===1?'':'s'):''}.`);}catch(e){restore(before);message(e.message,true);}}
function duplicateSavedIsometry(id){const old=objectById(id);if(!old)return;const before=snapshot(),copy=JSON.parse(JSON.stringify(old));delete copy.id;const o=newObject('isometry',{...copy,label:autoIsometryName(old.mode)});selected=new Set([o.id]);commit(before);message('Duplicated as '+o.label+'.');}
function applySavedIsometry(id,ids=[...selected],stay=false){try{if(!id||!objectById(id))throw Error('Choose a saved isometry');const targets=applySourceIds(ids);if(!targets.length){isoApplyId=id;setTool('applyIsometry');message('Click objects one by one to apply '+(objectById(id)?.label||'the isometry')+'.');return[];}const made=applySelection(targets,id,isoApplyAction,Math.max(1,parseInt($('isoApplyCopies')?.value)||1));if(!stay)setTool('select');return made;}catch(e){message(e.message,true);return[];}}
function renderIsometries(){const root=$('isometryList');if(!root)return;for(const o of state.objects)if(o.type==='isometry'&&!String(o.label||'').trim())o.label=autoIsometryName(o.mode,o.id);root.replaceChildren();const defs=state.objects.filter(o=>o.type==='isometry');if(!defs.length){const empty=document.createElement('div');empty.className='isometry-empty';empty.textContent='No saved isometries yet.';root.appendChild(empty);}
 for(const o of defs){const linked=[...selected].some(id=>objectById(id)?.type==='image'&&(objectById(id).isometryId||objectById(id).parents[1])===o.id),row=document.createElement('div');row.className='isometry-row'+(selected.has(o.id)?' selected':'')+(linked?' linked':'');row.dataset.isometryId=o.id;row.tabIndex=0;
  const head=document.createElement('div');head.className='isometry-head';const name=document.createElement('input');name.className='isometry-name';name.value=o.label;name.setAttribute('aria-label','Name of '+o.id);name.onchange=()=>{const before=snapshot();o.label=name.value.trim()||autoIsometryName(o.mode,o.id);commit(before);};const type=document.createElement('span');type.className='isometry-type';type.textContent=ISOMETRY_TYPES[o.mode];head.append(name,type);
  const desc=document.createElement('div');desc.className='isometry-description';desc.textContent=isometryDescription(o);const actions=document.createElement('div');actions.className='isometry-actions';for(const[label,fn]of[['Apply',()=>{isoApplyId=o.id;applySavedIsometry(o.id);}],['Edit',()=>beginIsometryCreator(o.mode,o.id)],['Duplicate',()=>duplicateSavedIsometry(o.id)],['Delete',()=>deleteSavedIsometry(o.id)]]){const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.isoAction=label.toLowerCase();b.onclick=ev=>{ev.stopPropagation();fn();};actions.appendChild(b);}row.append(head,desc,actions);
  row.onclick=ev=>{if(ev.target.closest('button,input'))return;selected=new Set([o.id]);schedule();};row.onkeydown=ev=>{if(ev.key==='Enter'&&ev.target===row){selected=new Set([o.id]);schedule();}};row.onmouseenter=()=>previewSavedIsometry(o.id);row.onmouseleave=clearTransformPreview;root.appendChild(row);
 }
 if(tool==='applyIsometry')renderIsometryApplyChoices();
}
function renderIsometryApplyChoices(){const host=$('isoApplyChoices');if(!host)return;host.replaceChildren();const defs=state.objects.filter(o=>o.type==='isometry');if(!defs.some(o=>o.id===isoApplyId))isoApplyId=defs[0]?.id||null;for(const o of defs){const b=document.createElement('button');b.type='button';b.className='iso-choice'+(o.id===isoApplyId?' active':'');b.dataset.isoApplyId=o.id;b.textContent=o.label;b.title=isometryDescription(o);b.setAttribute('aria-pressed',String(o.id===isoApplyId));b.onclick=()=>{isoApplyId=o.id;renderIsometryApplyChoices();message('Apply '+o.label+' to the selection, or click objects one by one.');};b.onmouseenter=()=>previewSavedIsometry(o.id);b.onmouseleave=clearTransformPreview;host.appendChild(b);}if(!defs.length){const span=document.createElement('span');span.className='small';span.textContent='No saved isometries';host.appendChild(span);}$('isoApplyNow').disabled=!isoApplyId;$('isoApplyPrompt').textContent=isoApplyId?(selected.size?'Ready for the current selection.':'Or click objects one by one.'):'Create an isometry first.';if(tool==='applyIsometry')toolInstruction($('isoApplyPrompt').textContent);}
// Euclidean carriers in the disk chart. Finite segments and arcs retain samples solely to restrict intersections to the drawn part.
function resultCurveCarriers(r){
 if(!r)return[];const out=[],addLine=(a,b,samples=null)=>{if(a&&b&&H.abs2(H.sub(b,a))>1e-20)out.push({kind:'line',a,b,samples});},addCircle=(c,radius,samples=null)=>{if(c&&Number.isFinite(radius)&&radius>0)out.push({kind:'circle',c,r:radius,samples});},addGeo=(g,samples=null)=>{if(!g)return;if(g.diameter)addLine(g.endpoints[0],g.endpoints[1],samples);else addCircle(g.c,g.r,samples);};
 if(r.geo)addGeo(r.geo,['segment','ray','arc'].includes(r.kind)?samplesFor(r)[0]:null);
 if(r.circle)addCircle(r.circle.center,r.circle.radius);
 if(r.hypercycle){const samples=H.sampleHypercycle(r.hypercycle);r.hypercycle.branches.forEach((c,i)=>addCircle(c.c,c.r,samples[i]));}
 if(r.horocycle)addCircle(r.horocycle.center,r.horocycle.radius);
 if(r.geodesic)addGeo(r.geodesic);
 if(!out.length&&r.kind==='arc')for(const branch of samplesFor(r)){const side=H.circularArcFromPoints(branch);if(!side)continue;if(side.kind==='tileLine')addLine(side.a,side.b,branch);else addCircle(side.c,side.radius,branch);}
 return out;
}
function carrierIncludesPoint(carrier,p){if(!carrier.samples)return true;if(H.abs(p)>=1-1e-7)return false;for(const branch of[carrier.samples])for(let i=1;i<branch.length;i++){const q=nearestOnModelSegment(p,branch[i-1],branch[i]);if(H.abs2(H.sub(q,p))<4e-8)return true;}return false;}
function carrierPairIntersections(a,b){
 const out=[],inside=p=>{if(Number.isFinite(p.x)&&Number.isFinite(p.y)&&H.abs(p)<1-1e-7)out.push(p);};
 if(a.kind==='line'&&b.kind==='line'){const u=H.sub(a.b,a.a),v=H.sub(b.b,b.a),den=H.cross(u,v);if(Math.abs(den)<1e-14)return out;inside(H.add(a.a,H.scale(u,H.cross(H.sub(b.a,a.a),v)/den)));return out;}
 if(a.kind==='line'||b.kind==='line'){const l=a.kind==='line'?a:b,c=a.kind==='line'?b:a,direction=H.unit(H.sub(l.b,l.a)),v=H.sub(c.c,l.a),foot=H.add(l.a,H.scale(direction,H.dot(v,direction))),d=H.abs(H.sub(c.c,foot)),h2=c.r*c.r-d*d;if(h2<-1e-12)return out;const h=Math.sqrt(Math.max(0,h2));inside(H.add(foot,H.scale(direction,h)));inside(H.add(foot,H.scale(direction,-h)));return out;}
 const delta=H.sub(b.c,a.c),d=H.abs(delta);if(d<1e-14||d>a.r+b.r+1e-10||d<Math.abs(a.r-b.r)-1e-10)return out;const x=(a.r*a.r-b.r*b.r+d*d)/(2*d),h2=a.r*a.r-x*x;if(h2<-1e-10)return out;const h=Math.sqrt(Math.max(0,h2)),u=H.scale(delta,1/d),base=H.add(a.c,H.scale(u,x)),perp=H.scale(H.perp(u),h);inside(H.add(base,perp));inside(H.sub(base,perp));return out;
}
function sampledIntersectionOfResults(a,b,near){let best=null,bd=Infinity;for(const ba of samplesFor(a))for(let i=1;i<ba.length;i++)for(const bb of samplesFor(b))for(let j=1;j<bb.length;j++){const p=segmentIntersection(ba[i-1],ba[i],bb[j-1],bb[j]);if(!p||H.abs(p)>=1-1e-7)continue;const d=H.abs2(H.sub(p,near));if(d<bd){bd=d;best=p;}}return best;}
function intersectionForResults(a,b,near){
 const ac=resultCurveCarriers(a),bc=resultCurveCarriers(b);if(!ac.length||!bc.length)return sampledIntersectionOfResults(a,b,near);let best=null,bd=Infinity;
 for(const x of ac)for(const y of bc)for(const p of carrierPairIntersections(x,y)){if(!carrierIncludesPoint(x,p)||!carrierIncludesPoint(y,p))continue;const d=H.abs2(H.sub(p,near));if(d<bd){bd=d;best=p;}}
 return best;
}
function drawIsometryGhost(id,host,transform){const o=objectById(id);if(!o||o.type==='isometry')return;const r=resolve(id);if(!r||r.kind==='error')return;try{const q=transformResult(r,z=>ISO.apply(transform,z)),group=el('g',{'data-isometry-preview':id,'data-selection-highlight':'hover'},host);if(q.point){const p=toScreen(q.point);if(Number.isFinite(p.x))el('circle',{cx:p.x,cy:p.y,r:4,stroke:'var(--selection-hover)','stroke-width':1.5},group);}for(const branch of samplesFor(q)){const d=pathD(branch,q.kind==='polygon');if(d)el('path',{d,stroke:'var(--selection-hover)','stroke-width':1.3,'stroke-dasharray':'5 3'},group);}}catch(e){}}
function renderIsometryPreviews(host){if(isoCreator)for(const id of[...isoCreator.refs,...isoCreator.components])if(!selected.has(id))drawObjectHighlight(id,'hover',host);
 if(isoTransformPreviewId){const r=resolve(isoTransformPreviewId);if(r?.transform){const sources=applySourceIds([...selected]);for(const id of sources)drawIsometryGhost(id,host,r.transform);const o=objectById(isoTransformPreviewId);if(o)for(const id of[...o.parents,...(o.components||[])])if(!selected.has(id))drawObjectHighlight(id,'hover',host);}}
}
function samplesFor(r){if(!r)return[];if(r.kind==='wrapped')return r.pieces.map(p=>p.points).concat(r.liftBranches||[]);if(r.kind==='groupOrbit')return[];if(r.kind==='domain')return r.polygons.map(poly=>poly.flatMap((p,i)=>H.geodesicSegmentSamples(H.geodesicFromPoints(p,poly[(i+1)%poly.length]),p,poly[(i+1)%poly.length],12).slice(0,-1)).concat([poly[0]]));if(r.kind==='arc'||r.kind==='segment'||r.kind==='ray')return[r.points];if(r.kind==='coordinateGrid')return r.items.map(item=>gridItemSamples(item));if(r.geo)return[H.sampleGeodesic(r.geo)];if(r.circle)return[H.sampleCircle(r.circle.center,r.circle.radius)];if(r.hypercycle)return H.sampleHypercycle(r.hypercycle);if(r.horocycle)return[H.sampleCircle(r.horocycle.center,r.horocycle.radius)];if(r.points)return[r.points.flatMap((p,i)=>H.geodesicSegmentSamples(H.geodesicFromPoints(p,r.points[(i+1)%r.points.length]),p,r.points[(i+1)%r.points.length],24).slice(0,-1)).concat([r.points[0]])];if(r.branches)return r.branches;if(r.tiling)return r.tiling.triangles.map(x=>x.points);if(r.tessellation)return r.tessellation.polygons.map(poly=>poly.flatMap((p,i)=>H.geodesicSegmentSamples(H.geodesicFromPoints(p,poly[(i+1)%poly.length]),p,poly[(i+1)%poly.length],8).slice(0,-1)).concat([poly[0]]));return[];}
function nearestIndex(a,p){let k=0,d=Infinity;a.forEach((z,i)=>{const q=H.abs2(H.sub(z,p));if(q<d){d=q;k=i;}});return k;}
function domainPresetValue(){const raw=$('domainPreset')?.value||'custom';return raw==='known'?($('knownFamily')?.value||'triangleSurface'):raw;}
let triangleFamily=null;
function domainGenusValue(o){return Math.max(2,Math.min(8,parseInt(o?.genus)||2));}
function triangleGenusValue(o){return Math.max(2,Math.min(7,parseInt(o?.genus)||2));}
function triangleAliases(action){return(action.aliases||[action.label]).filter(label=>label!==action.label);}
function triangleChoice(action){const suffix=triangleAliases(action).length?' · same: '+triangleAliases(action).join(', '):'';return`${action.label} · (${action.signature.join(',')})${suffix}${action.name?' · '+action.name:''}`;}
function triangleShortChoice(action){return `${action.label} · (${action.signature.join(',')})${action.name?' · '+String(action.name).split(' = ')[0]:''}`;}
function trianglePresentationDetails(action){return `${triangleChoice(action)} — other presentations: ${triangleActionsFor(action).map(a=>`${a.label} (${a.signature.join(',')})`).join(', ')}`;}
function compareTriangleActions(a,b){const number=label=>Number(/^T\d+\.(\d+)$/.exec(label)?.[1]||0);return number(a.label)-number(b.label)||a.label.localeCompare(b.label);}
function triangleActionsAtGenus(genus){return TRIANGLE_SURFACE_DATA.filter(action=>action.genus===genus).slice().sort(compareTriangleActions);}
const DOMAIN_PRESET_NAMES={known:'Known surface',custom:'Glue my own polygon',triangleSurface:'Known surface',regularPolygon:'Known surface',pq:'Reflection {P,Q}',pqr:'Reflection (p,q,r)',g2:'4g-gon, g = 2',g3:'4g-gon, g = 3',g4:'4g-gon, g = 4',g5:'4g-gon, g = 5',g6:'4g-gon, g = 6',wiman1:'Wiman type I',wiman2:'Wiman type II',bolza:'Bolza octagon',klein:'Klein quartic 14-gon',picard:'Picard curve 24-gon',bring:'Bring curve 20-gon'};
function domainSourceValue(preset){return['triangleSurface','regularPolygon'].includes(preset)?'known':preset;}
function domainPresetOptions(current){const out=['known','custom','pq','pqr'].map(value=>[value,DOMAIN_PRESET_NAMES[value]]);if(current&&!out.some(([value])=>value===current))out.push([current,'Current: '+(DOMAIN_PRESET_NAMES[current]||'legacy domain')]);return out;}

function regularSourceKey(type,genus){return type==='standard'?'g'+genus:type;}
function domainSourceKey(o){return o.preset==='regularPolygon'?regularSourceKey(o.regularPreset||'wiman1',domainGenusValue(o)):o.preset;}
function regularGenusLimit(o){return o?.regularPreset==='standard'?6:8;}
function regularGenusChoices(o){const genus=domainGenusValue(o);if(o.regularPreset==='standard')return Array.from({length:5},(_,i)=>i+2);return [...new Set([...(genus<8?[genus]:[]),8])];}
function wimanTriangleAction(type,genus){const signature=type==='wiman1'?[2,2*genus+1,4*genus+2]:[2,4*genus,4*genus],order=type==='wiman1'?4*genus+2:4*genus;return TRIANGLE_SURFACE_DATA.find(action=>action.genus===genus&&[action,...(action.triangleAliases||[])].some(a=>a.signature.join(',')===signature.join(',')&&a.order===order))||null;}
function domainSourceSideNumbers(o){return HyperDomain.preset(domainSourceKey(o),domainGenusValue(o))?.sideNumbers;}
function regularPolygonNoteText(o){const g=domainGenusValue(o),type=o.regularPreset||'standard';if(type==='standard')return`Standard 4g-gon, g = ${g} · no triangle-surface entry`;const label=`Wiman type ${type==='wiman1'?'I':'II'}, g = ${g}`;if(g>=8)return label+' · beyond the embedded triangle-surface range';const action=wimanTriangleAction(type,g);return label+(action?' · in Triangle surface: '+triangleChoice(action):'');
}
function triangleActionsFor(o){
 const id=typeof o==='string'?o:o?.triangleId;if(!id)return[];const base=TRIANGLE_SURFACE_DATA.find(a=>a.label===id||(a.triangleAliases||[]).some(x=>x.label===id));return base?HyperTriangle.aliasActions(base):[];
}
function triangleAlias(preset,genus){
 if(preset==='picard')return'T3.3';if(preset==='bring')return'T4.2';if(preset!=='wiman1'||genus>7)return null;
 const signature=[2,2*genus+1,4*genus+2],matches=TRIANGLE_SURFACE_DATA.filter(a=>a.genus===genus&&a.order===4*genus+2&&a.signature.every((v,i)=>v===signature[i]));return matches.find(a=>a.name?.includes('Wiman'))?.label||matches[0]?.label||null;
}
function trianglePresetData(o){
 const id=o.triangleActionId||o.triangleId||triangleAlias(o.preset,domainGenusValue(o)),action=HyperTriangle.recordOf(id),result=HyperTriangle.domain(action,o.triangleCentre||'r');o.triangleFamily=o.triangleFamily||(id==='T3.3'?'picard':id==='T4.2'?'bring':triangleAlias('wiman1',action.genus)===action.label?'wiman1':null);const recipe=result.pairing.flatMap((target,source)=>source<target?[[source,target,'reverse']]:[]),pairs=HyperDomain.makePairs(result.points,recipe),sideNumbers=result.points.map((_,side)=>pairs.find(p=>p.source===side||p.target===side)?.index??side+1);
 return{key:'triangleSurface',n:result.points.length,points:result.points,pairs,recipe,note:`${triangleChoice(action)}; Dirichlet centre ${o.triangleCentre||'r'}; systole ${result.systole.toFixed(9)}.`,kind:'surface',sideNumbers,genus:action.genus,action,systole:result.systole,tiling:null};
}
function syncTriangleChoices(o){
 const show=o.preset==='triangleSurface';if($('triangleSurfaceChoiceRow'))$('triangleSurfaceChoiceRow').hidden=!show;if(!show)return;
 const genus=triangleGenusValue(o),select=$('triangleSurface');$('triangleGenus').value=String(genus);$('triangleCentre').value=o.triangleCentre||'r';select.replaceChildren();for(const action of triangleActionsAtGenus(genus)){const option=document.createElement('option');option.value=action.label;option.textContent=triangleShortChoice(action);option.title=triangleChoice(action);select.appendChild(option);}select.value=o.triangleId&&triangleActionsAtGenus(genus).some(a=>a.label===o.triangleId)?o.triangleId:select.options[0]?.value||'';
}
function domainOptionValues(){return{preset:domainPresetValue(),kind:$('domainKind')?.value||'surface',regularPreset:$('regularPolygonPreset')?.value||'standard',layers:Math.max(1,Math.min(8,parseInt($('domainLayers')?.value)||1)),genus:domainPresetValue()==='triangleSurface'?triangleGenusValue({genus:$('triangleGenus')?.value}):domainGenusValue({genus:$('domainGenus')?.value}),triangleId:$('triangleSurface')?.value||'T2.1',triangleCentre:$('triangleCentre')?.value||'r',labels:$('domainLabels')?.value||'numbers',arrowClass:Number($('domainArrowClass')?.value||1),orientation:$('domainOrientation')?.value||'reverse',p:Number($('domainP')?.value||7),q:Number($('domainQ')?.value||3),r:Number($('domainR')?.value||7),saved:[...($('domainSaved')?.selectedOptions||[])].map(x=>x.value)};}
function syncDomainOptions(o){const opts=o?{preset:o.preset||'custom',kind:o.kind||'reflection',regularPreset:o.regularPreset||'standard',layers:o.layers===undefined?1:objectNumber(o.layers),genus:o.preset==='triangleSurface'?triangleGenusValue(o):domainGenusValue(o),triangleFamily:o.triangleFamily||null,triangleId:o.triangleId||'T2.1',triangleCentre:o.triangleCentre||'r',labels:o.sideLabels||'numbers',arrowClass:o.arrowClass||1,orientation:o.orientation||'reverse',p:o.p||7,q:o.q||3,r:o.r||7,saved:o.generators||[]}:{preset:'custom',kind:'surface',regularPreset:'standard',layers:1,genus:2,triangleFamily:null,triangleId:'T2.1',triangleCentre:'r',labels:'numbers',arrowClass:1,orientation:'reverse',p:7,q:3,r:7,saved:[]};if(o?.preset==='triangleSurface')opts.triangleId=o.triangleActionId||opts.triangleId;triangleFamily=o?.triangleFamily||null;
 if(['triangleSurface','regularPolygon'].includes(opts.preset))opts.kind='surface';if(['pq','pqr'].includes(opts.preset))opts.kind='reflection';if(opts.preset==='regularPolygon')opts.genus=Math.min(regularGenusLimit(opts),opts.genus);
 const menu=$('domainPreset');if(menu){menu.replaceChildren();for(const[value,name]of domainPresetOptions(opts.preset))menu.appendChild(new Option(name,value));menu.value=domainSourceValue(opts.preset);}if($('knownFamily'))$('knownFamily').value=['triangleSurface','regularPolygon'].includes(opts.preset)?opts.preset:'triangleSurface';if($('domainCustomGuide'))$('domainCustomGuide').hidden=opts.preset!=='custom';if($('triangleSurfaceFields'))$('triangleSurfaceFields').hidden=!['triangleSurface','regularPolygon'].includes(opts.preset);if($('triangleChoiceFields'))$('triangleChoiceFields').hidden=opts.preset!=='triangleSurface';if($('domainKindRow'))$('domainKindRow').hidden=['triangleSurface','regularPolygon','pq','pqr'].includes(opts.preset);
 for(const[k,id]of Object.entries({kind:'domainKind',regularPreset:'regularPolygonPreset',layers:'domainLayers',genus:'domainGenus',labels:'domainLabels',arrowClass:'domainArrowClass',orientation:'domainOrientation',p:'domainP',q:'domainQ',r:'domainR'})){if($(id))$(id).value=opts[k];}if($('domainSaved')){$('domainSaved').replaceChildren();for(const iso of state.objects.filter(x=>x.type==='isometry')){const op=document.createElement('option');op.value=iso.id;op.textContent=iso.label;op.selected=opts.saved.includes(iso.id);$('domainSaved').appendChild(op);} }syncTriangleChoices(opts);
 const reflection=opts.kind==='reflection',saved=opts.kind==='saved',fixed=['triangleSurface','regularPolygon','pq','pqr'].includes(opts.preset),regular=opts.preset==='regularPolygon',orientation=!regular&&opts.kind==='surface'&&['custom','klein','bolza'].includes(opts.preset)||!regular&&opts.kind==='surface'&&String(opts.preset).startsWith('g'),genus=regular||['wiman1','wiman2'].includes(opts.preset);
 if($('domainKind'))$('domainKind').disabled=fixed;if($('regularPolygonFields'))$('regularPolygonFields').hidden=!regular;if($('regularPolygonNote')){$('regularPolygonNote').hidden=!regular;$('regularPolygonNote').textContent=regular?regularPolygonNoteText(opts):'';$('regularPolygonNote').title=$('regularPolygonNote').textContent;}if($('domainPqrFields'))$('domainPqrFields').hidden=!reflection||!['pq','pqr'].includes(opts.preset);if($('domainRLabel'))$('domainRLabel').hidden=opts.preset!=='pqr';if($('domainGenusRow')){$('domainGenusRow').hidden=!genus;$('domainGenus').max=String(regular?regularGenusLimit(opts):8);$('domainGenus').min=String(regular&&opts.regularPreset!=='standard'&&!(o?.preset==='regularPolygon'&&domainGenusValue(o)<8)?8:2);}if($('domainSavedRow'))$('domainSavedRow').hidden=!saved;if($('domainLabelsRow'))$('domainLabelsRow').hidden=reflection;if($('domainArrowTypeLabel'))$('domainArrowTypeLabel').hidden=reflection||opts.labels!=='arrows';if($('domainOrientationRow'))$('domainOrientationRow').hidden=!orientation;if($('domainOrientation'))$('domainOrientation').disabled=!orientation;
 if($('domainStatus'))$('domainStatus').textContent=saved?'Choose saved isometries above, then click the polygon.':reflection?'Click the canvas to construct the reflection layers.':opts.preset==='custom'?'Choose a polygon, then side a and its partner side b. Click an arrow to change the identification.':opts.preset==='triangleSurface'?'Choose a surface, then click to place its Dirichlet domain.':regular?'Choose a regular surface, then click to place its Dirichlet domain.':'Choose a domain in Advanced or load a legacy scene.';updateCustomGlueStatus();}
function domainOptionChanged(){toolInstruction(HINTS.fundamental);const opts=domainOptionValues(),alias=triangleAlias(opts.preset,opts.genus),selectedDomain=editTargets().find(o=>o.type==='fundamental'),family=alias?opts.preset:(selectedDomain?.triangleFamily||triangleFamily)==='wiman1'?'wiman1':null;if(['triangleSurface','regularPolygon'].includes(opts.preset))opts.kind='surface';if(['pq','pqr'].includes(opts.preset))opts.kind='reflection';if(opts.preset==='regularPolygon'){opts.genus=Math.min(regularGenusLimit(opts),opts.genus);if(opts.regularPreset!=='standard'&&(selectedDomain?.preset!=='regularPolygon'||(selectedDomain.regularPreset||'standard')!==opts.regularPreset))opts.genus=8;}if(alias){opts.preset='triangleSurface';opts.kind='surface';opts.triangleId=alias;opts.genus=HyperTriangle.recordOf(alias).genus;}if(family){const id=triangleAlias(family,opts.genus);if(id)opts.triangleId=id;opts.triangleFamily=family;}if(selectedDomain){const before=snapshot(),reshaped=opts.preset!==selectedDomain.preset||opts.regularPreset!==(selectedDomain.regularPreset||'wiman1')||opts.genus!==domainGenusValue(selectedDomain)||opts.triangleId!==selectedDomain.triangleId||opts.triangleCentre!==(selectedDomain.triangleCentre||'r');if(opts.preset!=='custom'&&reshaped)selectedDomain.sideNumbers=domainSourceSideNumbers(opts);Object.assign(selectedDomain,{preset:opts.preset,kind:opts.kind,regularPreset:opts.regularPreset,layers:opts.layers,genus:opts.genus,triangleFamily:opts.triangleFamily||null,triangleId:opts.triangleId,triangleCentre:opts.triangleCentre,sideLabels:opts.labels,arrowClass:opts.arrowClass,orientation:opts.orientation,p:opts.p,q:opts.q,r:opts.r,generators:opts.saved});commit(before);syncDomainOptions(selectedDomain);return;}syncDomainOptions({...opts,sideLabels:opts.labels,generators:opts.saved});syncPlacementControls();}

function domainDataFor(o){
 if(o.preset==='regularPolygon')return HyperDomain.preset(domainSourceKey(o),domainGenusValue(o));
 if(o.preset==='triangleSurface'||triangleAlias(o.preset,domainGenusValue(o)))return trianglePresetData(o);
 if(o.preset&&o.preset!=='custom'){const d=HyperDomain.preset(o.preset,domainGenusValue(o));if(d)return d;}
 if(o.parents?.length){const src=resolve(o.parents[0]);if(src?.points)return{points:src.points.map(z=>({x:z.x,y:z.y})),custom:true};return null;}
 return HyperDomain.preset(o.preset||'bolza',domainGenusValue(o));
}
function domainResult(o){
 const kind=o.kind||(!o.preset?'reflection':'surface'),layers=Math.max(1,Math.min(8,o.layers===undefined?1:objectNumber(o.layers)||1));
 if(kind==='reflection'&&['pq','pqr'].includes(o.preset)){
  if(o.preset==='pq')return{kind:'tessellation',tessellation:H.regularTiling(objectNumber(o.p),objectNumber(o.q),layers),validation:HyperDomain.validateReflection()};
  return{kind:'triangleTiling',tiling:H.triangleTiling(objectNumber(o.p),objectNumber(o.q),objectNumber(o.r),layers),draw:o.draw||'triangles',colouring:o.colouring||'checkerboard',shadeABC:!!o.shadeABC,validation:HyperDomain.validateReflection()};
 }
 if(['pq','pqr'].includes(o.preset))return{kind:'error',error:'Reflection {P,Q} and (p,q,r) presets require Reflection generators.'};
 const data=domainDataFor(o);if(!data)return{kind:'error',error:'Choose a polygon for a custom domain.'};
 if(kind==='reflection'){
  const depth=o.depth===undefined?layers-1:o.depth;
  return{kind:'tessellation',tessellation:{polygons:reflectionGroup(data.points,depth)},validation:HyperDomain.validateReflection()};
 }
 if(kind==='saved'){
  const selectedGenerators=(o.generators||[]).map(id=>{const iso=objectById(id);return iso?{id,map:isometryTransform(iso,new Set())}:null}).filter(Boolean);
  if(!selectedGenerators.length)return{kind:'error',error:'Choose at least one saved isometry.'};
  const generators=selectedGenerators.flatMap(gen=>[gen,{id:gen.id+'^-1',map:ISO.inverse(gen.map)}]);
  const levels=HyperDomain.genericLayers(data.points,generators,layers),validation={type:'saved',valid:true,text:`saved-isometry group (${selectedGenerators.length} generator${selectedGenerators.length===1?'':'s'}, with inverses)`,cycles:[]};
  return{kind:'domain',preset:o.preset||'custom',domain:data.points,points:data.points,pairs:[],generators,levels,polygons:levels.flat().map(rec=>rec.points),validation};
 }
 const recipes=(o.sidePairs||[]).map(p=>[p.source,p.target,p.reflected?'reverse':'direct']),pairs=o.preset==='custom'?HyperDomain.makePairs(data.points,recipes):(data.pairs||[]);
 if(!pairs.length){const levels=[[{T:ISO.identity(),points:HyperDomain.clonePoints(data.points),word:[]}]];return{kind:'domain',preset:o.preset||'custom',domain:data.points,points:data.points,pairs,generators:[],levels,polygons:[data.points],sideNumbers:o.sideNumbers||data.sideNumbers||data.points.map((_,side)=>pairs.find(p=>p.source===side||p.target===side)?.index??side+1),validation:{type:'warning',valid:false,text:'Choose two polygon sides to add a pairing.',cycles:[]}};}
 const exact=String(domainSourceKey(o)).startsWith('g')||domainSourceKey(o)==='bolza',generators=[...HyperDomain.augmentPairs(data.points,pairs).values()],levels=exact?HyperDomain.normalSurfaceLayers(data.points,pairs,layers):HyperDomain.genericLayers(data.points,generators,layers);
 return{kind:'domain',preset:o.preset||'custom',domain:data.points,points:data.points,pairs,generators,levels,polygons:levels.flat().map(rec=>rec.points),validation:HyperDomain.validateSurface(data.points,pairs),sideNumbers:o.sideNumbers||data.sideNumbers||data.points.map((_,side)=>pairs.find(p=>p.source===side||p.target===side)?.index??side+1)};
}
function domainSideLabelData(o,r){if(!r||r.kind!=='domain'||(o.sideLabels||'numbers')==='none')return[];const mode=o.sideLabels||'numbers',centre=centroid(r.domain),labels=[];const labelsBySide=new Map();for(const p of r.pairs)for(const [side,other]of[[p.source,p.target],[p.target,p.source]]){if(labelsBySide.has(side))continue;const a=r.domain[side],b=r.domain[(side+1)%r.domain.length],mid=H.lerp(a,b,.5),out=H.unit(H.sub(mid,centre)),point=H.add(mid,H.scale(out,.045));let text;
  if(mode==='arrows')text=['','→','⇒','⇛'][o.arrowClass||1];else if(mode==='letters'){const letter=String.fromCharCode(96+p.index);text=side===p.source?letter:letter+'⁻¹';}else text=String(r.sideNumbers?.[side]??p.index);labelsBySide.set(side,{point,text,source:other,index:p.index,side});}
 return[...labelsBySide.values()];}
function domainLetterText(text){if(/^[a-z]$/.test(text))return'$'+text+'$';const m=/^([a-z])⁻¹$/.exec(text);if(m)return'$'+m[1]+'^{-1}$';if(text==='→')return'$\rightarrow$';if(text==='⇒')return'$\Rightarrow$';if(text==='⇛')return'$\Rrightarrow$';
 return'$'+text+'$';}
function domainLabelItems(o,r,model){return domainSideLabelData(o,r).map((label,i)=>({id:o.id+'-side-label-'+i,comment:`${o.id} side label ${label.text}`,kind:'label',point:chartPoint(label.point),text:domainLetterText(label.text),styleName:'label',override:o.override?{...o.override}:undefined,anchor:'west',annotation:true,paint:objectPaint(o)}));}
function drawDomain(o,group,r){
 for(const poly of r.polygons)for(let i=0;i<poly.length;i++)drawPath(o,group,H.geodesicSegmentSamples(H.geodesicFromPoints(poly[i],poly[(i+1)%poly.length]),poly[i],poly[(i+1)%poly.length],12),false,true);
 const labels=domainSideLabelData(o,r);for(const label of labels)addText(o,group,label.point,label.text,false,true);
 if((o.sideLabels||'numbers')!=='letters')return;
 const nodes=[...($('labelLayer')?.children||[])].filter(node=>node.dataset.id===o.id).slice(-labels.length);
 for(let i=0;i<labels.length;i++){const letter=labels[i].text.includes('⁻¹')?labels[i].text[0].toUpperCase():labels[i].text[0],node=nodes[i];if(!node)continue;node.dataset.groupLetter=letter;node.title=`Add ${letter} to the axis word`;node.style.cursor='pointer';node.style.pointerEvents='auto';
  node.addEventListener('click',ev=>{ev.preventDefault();ev.stopPropagation();showTab('group');const input=$('groupWordInput');if(input){input.value=(input.value.trim()+' '+letter).trim();input.focus();}});
 }
}

function customGlueDomain(polygonId){return state.objects.find(x=>x.type==='fundamental'&&x.kind==='surface'&&x.preset==='custom'&&x.parents[0]===polygonId)||null;}
function customGluePolygon(){
 const current=steps.find(s=>s.kind==='side');if(current)return objectById(current.polygon);
 const selectedObject=editTargets().find(o=>o.type==='polygon'||o.type==='fundamental'&&o.preset==='custom');return selectedObject?.type==='polygon'?selectedObject:objectById(selectedObject?.parents[0]);
}
function updateCustomGlueStatus(){
 const status=$('domainStatus'),undo=$('domainUndoPair');if(!status||!undo)return;const polygon=customGluePolygon(),domain=polygon&&customGlueDomain(polygon.id),pairs=domain?.sidePairs||[],n=polygon?resolve(polygon.id).points.length:0,free=Math.max(0,n-2*pairs.length),pending=steps.find(s=>s.kind==='side'),validation=domain&&resolve(domain.id).validation;
 status.textContent=pending?`Side a = ${pending.side+1}; choose its partner side b. ${pairs.length} pairs; ${free} unpaired sides.${validation?' '+validation.text:''}`:polygon?`Choose side a, then side b. ${pairs.length} pairs; ${free} unpaired sides.${validation?' '+validation.text:''}`:'Choose a polygon, then side a and its partner side b. Click an arrow to change the identification.';
 undo.disabled=!pairs.length&&!pending;
}
function flipGluePair(polygonId,index){
 const domain=customGlueDomain(polygonId),pair=domain?.sidePairs[index];if(!pair)return;const before=snapshot();pair.reflected=!pair.reflected;commit(before);message(`Pair ${index+1}: ${pair.reflected?'orientation-reversing':'orientation-preserving'}.`);
}
function undoLastGluePair(){
 const polygon=customGluePolygon(),domain=polygon&&customGlueDomain(polygon.id);if(!polygon)return message('Choose a custom-glued polygon first.',true);
 if(!domain?.sidePairs.length){steps=[];updateCustomGlueStatus();schedule();return;}
 const before=snapshot();domain.sidePairs.pop();commit(before);message('Removed the last side pair.');
}
function drawCustomGlueGuide(host){
 if(tool!=='fundamental'||domainPresetValue()!=='custom')return;updateCustomGlueStatus();const polygon=customGluePolygon();if(!polygon)return;
 const r=resolve(polygon.id),points=r.points,domain=customGlueDomain(polygon.id),pairs=domain?.sidePairs||[],colours=['#1f77b4','#d62728','#2a9d60','#9467bd','#c07800','#008b9a','#d1549b','#697d32'],group=el('g',{'data-custom-glue-guide':polygon.id},host);
 for(let i=0;i<points.length;i++){
  const index=pairs.findIndex(p=>p.source===i||p.target===i),pair=pairs[index],colour=index<0?'var(--muted)':colours[index%colours.length],a=points[i],b=points[(i+1)%points.length],samples=H.geodesicSegmentSamples(H.geodesicFromPoints(a,b),a,b,24),d=pathD(samples,false,state.view.model==='klein');
  el('path',{d,fill:'none',stroke:colour,'stroke-width':3,'stroke-dasharray':index<0?'5 4':'','data-glue-side':i,'data-glue-unpaired':index<0?'true':'false'},group);
  if(!pair)continue;const mid=toScreen(samples[12]),prev=toScreen(samples[11]),next=toScreen(samples[13]),angle=Math.atan2(next.y-prev.y,next.x-prev.x)+(pair.reflected?Math.PI:0),tip=H.C(mid.x+12*Math.cos(angle),mid.y+12*Math.sin(angle)),left=H.C(mid.x+8*Math.cos(angle+2.35),mid.y+8*Math.sin(angle+2.35)),right=H.C(mid.x+8*Math.cos(angle-2.35),mid.y+8*Math.sin(angle-2.35)),arrow=el('path',{d:`M${tip.x} ${tip.y}L${left.x} ${left.y}L${right.x} ${right.y}Z`,fill:colour,stroke:'var(--canvas)','stroke-width':2,'data-glue-arrow':index,'aria-label':`Pair ${index+1}: ${pair.reflected?'orientation-reversing':'orientation-preserving'}; click to flip`},group);arrow.style.pointerEvents='all';arrow.style.cursor='pointer';arrow.addEventListener('click',ev=>{ev.preventDefault();ev.stopPropagation();flipGluePair(polygon.id,index);});
 }
}
function decodeIsometryTransform(matrix){
 if(!matrix||!matrix.a||!matrix.b)throw Error('The translation needs a serializable disk matrix.');
 return ISO.fromDiskMatrix(H.C(Number(matrix.a.x)||0,Number(matrix.a.y)||0),H.C(Number(matrix.b.x)||0,Number(matrix.b.y)||0),!!matrix.reflection);
}
function domainSideAt(ev,polygon){const z=fromScreen(pointerPos(ev)),points=polygon.points;let best=0,dist=Infinity;for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length],samples=H.geodesicSegmentSamples(H.geodesicFromPoints(a,b),a,b,16);for(let k=1;k<samples.length;k++){const q=nearestOnModelSegment(z,samples[k-1],samples[k]),d=H.abs(H.sub(q,z));if(d<dist){dist=d;best=i;}}}return best;}
function clipDomainPoints(o){
 // Surface-kernel tilings are complete domain translates; clipId identifies their base domain only.
 if(o.type==='triangleTiling'&&o.triangleActionId)return null;const id=o.clipId;if(!id||id===o.id)return null;const target=objectById(id),r=target&&resolve(id);if(!r)return null;return r.points||r.domain||(target.type==='fundamental'?domainDataFor(target)?.points:null);}
function clipDomainFor(o){const pts=clipDomainPoints(o);if(!pts)return null;return polygonGeodesicOutline(pts,'disk').map(sceneMotionPoint).map(chartPoint);}
function geodesicPolygonsMeet(A,B){
 const outline=poly=>poly.flatMap((a,i)=>H.geodesicSegmentSamples(H.geodesicFromPoints(a,poly[(i+1)%poly.length]),a,poly[(i+1)%poly.length],12).slice(0,-1)),oa=outline(A),ob=outline(B);
 const on=(p,a,b)=>{if(H.abs(H.sub(p,a))<1e-8||H.abs(H.sub(p,b))<1e-8)return true;const ab=H.dist(a,b);return Number.isFinite(ab)&&H.dist(a,p)+H.dist(p,b)<=ab+1e-7;};
 const boundary=(p,poly)=>poly.some((a,i)=>on(p,a,poly[(i+1)%poly.length]));
 for(const p of A)if(boundary(p,B)||pointInDrawnPolygon(p,ob))return true;
 for(const p of B)if(boundary(p,A)||pointInDrawnPolygon(p,oa))return true;
 for(let i=0;i<A.length;i++)for(let j=0;j<B.length;j++){
  const a=A[i],b=A[(i+1)%A.length],c=B[j],d=B[(j+1)%B.length],p=H.geodesicIntersection(H.geodesicFromPoints(a,b),H.geodesicFromPoints(c,d));
  if(p&&on(p,a,b)&&on(p,c,d))return true;
 }
 return false;
}
function tilingRotation(o,domain,override){
 if(override)return override;
 const target=objectById(o.clipId),preset=target?.type==='fundamental'?target.preset:null,p=objectNumber(o.p),q=objectNumber(o.q),defaults={klein:[7,3,-Math.PI/7],bolza:[8,3,-Math.PI/8]},natural=target?.type==='fundamental'?HyperDomain.preset(preset,domainGenusValue(target)):null,d=defaults[preset]||natural?.tiling;
 if(o.rotation!==undefined)return{angle:objectNumber(o.rotation),centre:o.rotationCentre||(domain?centroid(domain):H.C())};
 if(d&&d[0]===p&&d[1]===q){
  if(d[2]==='vertices'&&domain?.length){const source=H.regularTiling(p,q,1).polygons[0][0],at=domain[0];return{angle:Math.atan2(at.y,at.x)-Math.atan2(source.y,source.x),centre:centroid(domain)};}
  return{angle:d[2],centre:o.rotationCentre||(domain?centroid(domain):H.C())};
 }
 return{angle:0,centre:o.rotationCentre||(domain?centroid(domain):H.C())};
}

function rotateTilingData(tiling,turn){
 if(!turn||!turn.angle)return tiling;const rotate=z=>H.rotatePoint(z,turn.centre,turn.angle),layers=tiling.layers?.map(layer=>layer.map(poly=>poly.map(rotate)));
 return{...tiling,polygons:tiling.polygons.map(poly=>poly.map(rotate)),...(layers?{layers}:{})};
}
function tilingPairCandidates(pair,polygon,endpointReversed=false){
 const a=polygon[pair.source],b=polygon[(pair.source+1)%polygon.length],c=polygon[pair.target],d=polygon[(pair.target+1)%polygon.length];
 return endpointReversed?[ISO.pairMap(a,b,d,c,!!pair.reflected)]:[pair.map];
}
function tilingGroupCheck(o,override){
 const target=objectById(o.clipId),domain=target?.type==='fundamental'?resolve(target.id):null;if(!domain||domain.kind!=='domain'||!domain.pairs.length)return{applicable:false};
 const turn=tilingRotation(o,domain.domain,override),rotate=z=>H.rotatePoint(z,turn.centre,turn.angle),p=objectNumber(o.p),q=objectNumber(o.q),source=H.regularTiling(p,q,1).polygons[0].map(rotate),natural=HyperDomain.preset(target.preset,domainGenusValue(target))?.tiling,vertexAligned=natural?.[0]===p&&natural?.[1]===q&&natural?.[2]==='vertices',vertices=vertexAligned?[...source]:H.regularTiling(p,q,3).polygons.flat().map(rotate);
 // A vertex-aligned domain needs only its adjacent tiles; other preset domains can map farther into the tiling.
 if(vertexAligned)for(const centre of source)for(let k=1;k<q;k++)for(const z of source)vertices.push(H.rotatePoint(z,centre,H.TAU*k/q));
 const cell=1e-5,bins=new Map(),key=(x,y)=>x+','+y;for(const z of vertices){const x=Math.floor(z.x/cell),y=Math.floor(z.y/cell),k=key(x,y);if(!bins.has(k))bins.set(k,[]);bins.get(k).push(z);}
 const nearest=z=>{const x=Math.floor(z.x/cell),y=Math.floor(z.y/cell);let best=Infinity;for(let i=x-1;i<=x+1;i++)for(let j=y-1;j<=y+1;j++)for(const u of bins.get(key(i,j))||[])best=Math.min(best,H.abs(H.sub(z,u)));return best;};
 const error=map=>{let worst=0;for(const v of source)worst=Math.max(worst,nearest(ISO.apply(map,v)));return worst;};
 let worst=0;for(const pair of domain.pairs){const e=Math.min(...tilingPairCandidates(pair,domain.domain,target.preset==='klein').map(error));if(e>1e-9)return{applicable:true,valid:false,pair:pair.index,error:e};worst=Math.max(worst,e);}return{applicable:true,valid:true,error:worst,centre:turn.centre,angle:turn.angle};
}

function findTilingGroupAlignment(o){
 const target=objectById(o.clipId),domain=target?.type==='fundamental'?resolve(target.id):null;if(!domain||domain.kind!=='domain')return null;const centre=centroid(domain.domain),n=domain.domain.length;
 for(let k=0;k<2*n;k++){const angle=(k>=n?k-2*n:k)*Math.PI/n,check=tilingGroupCheck(o,{angle,centre});if(check.valid)return{angle,centre,error:check.error};}return null;
}
function geodesicPieceInDomain(g,A,B,polygon,forced=null,allowVertex=false){
 const f=H.canonical(g),xa=f.phi(A).x,xb=f.phi(B).x,crossings=[],outline=polygonGeodesicOutline(polygon,'disk');
 const on=(p,a,b)=>H.dist(a,p)+H.dist(p,b)<=H.dist(a,b)+1e-8;
 for(let i=0;i<polygon.length;i++){
  const a=polygon[i],b=polygon[(i+1)%polygon.length],p=H.geodesicIntersection(g,H.geodesicFromPoints(a,b));if(!p||!on(p,a,b))continue;
  if(!crossings.some(q=>H.abs(H.sub(q.p,p))<1e-9))crossings.push({p,side:i,x:f.phi(p).x});
 }
 if(!allowVertex)for(const q of crossings)if(polygon.some(v=>H.abs(H.sub(v,q.p))<1e-9))return{vertex:q.p};crossings.sort((a,b)=>a.x-b.x);if(crossings.length<2)return null;
 const inside=p=>pointInDrawnPolygon(p,outline)||allowVertex&&polygon.some((a,i)=>on(p,a,polygon[(i+1)%polygon.length]));if(forced){const entry=crossings.find(q=>q.side===forced.side&&H.abs(H.sub(q.p,forced.point))<1e-7);if(!allowVertex&&entry&&polygon.some(v=>H.abs(H.sub(v,entry.p))<1e-9))return{vertex:entry.p};if(!entry)return null;const exit=crossings.find(q=>q!==entry&&inside(H.geodesicSegmentSamples(g,entry.p,q.p,2)[1]));if(!exit)return null;return{entry:entry.p,exit:exit.p,entrySide:entry.side,exitSide:exit.side};}let chosen=null;
 for(let i=0;i<crossings.length-1;i++){
  const a=crossings[i],b=crossings[i+1],mid=H.geodesicSegmentSamples(g,a.p,b.p,2)[1];if(inside(mid)){chosen=[a,b];break;}
 }
 if(!chosen)return null;const forward=xb>=xa?chosen:chosen.slice().reverse();
 return{entry:forward[0].p,exit:forward[1].p,entrySide:forward[0].side,exitSide:forward[1].side};
}
function closureCandidate(base,pieces,T){
 const info=ISO.info(T),traceLength=2*H.acosh(Math.abs(info.trace)/2),pieceLength=pieces.reduce((n,p)=>n+p.length,0),u=ISO.apply(T,base.endpoints[0]),v=ISO.apply(T,base.endpoints[1]),a=base.endpoints[0],b=base.endpoints[1],axisError=Math.min(H.abs(H.sub(u,a))+H.abs(H.sub(v,b)),H.abs(H.sub(u,b))+H.abs(H.sub(v,a)));
 return{info,traceLength,pieceLength,axisError,valid:info.kind==='hyperbolic'&&axisError<1e-8&&Math.abs(pieceLength-traceLength)<1e-8};
}
function wrappedGeodesicResult(o){
 const domain=resolve(o.parents[1]);let source;
 try{source=o.mode==='axis'?axisFromWord(o.parents[1],o.word):o.mode==='matrixAxis'?GroupAction.axisFromMatrix(decodeIsometryTransform(o.matrix)):resolve(o.parents[0]);}catch(e){return{kind:'error',error:e.message};}
 if(!source?.geo)return{kind:'error',error:'Choose a geodesic, segment or ray.'};if(!domain||domain.kind!=='domain'||!domain.pairs.length)return{kind:'error',error:'Choose a fundamental domain with side pairings.'};
 const cap=Math.max(1,Math.min(200,Math.floor(objectNumber(o.cap)||50))),base=source.geo,by=HyperDomain.augmentPairs(domain.domain,domain.pairs.map(pair=>({...pair,map:groupWordMap(pair,domain.domain)}))),pieces=[],crossings=[];let T=ISO.identity(),forced=null,error='';
 for(let step=0;step<cap;step++){
  let polygon,piece,entry,exit;
  if(o.mode==='matrixAxis'){
   // Pull the moving axis back into the fixed Dirichlet chart. Rebuilding a distant
   // polygon after dozens of compositions can collapse its vertices at |z|≈1.
   const inverse=ISO.inverse(T),local=H.geodesicFromPoints(ISO.apply(inverse,base.endpoints[0]),ISO.apply(inverse,base.endpoints[1])),localForced=forced&&{point:ISO.apply(inverse,forced.point),side:forced.side};
   polygon=domain.domain;piece=geodesicPieceInDomain(local,local.endpoints[0],local.endpoints[1],polygon,localForced,!!o.axisFallback);
   if(piece){entry=ISO.apply(T,piece.entry);exit=ISO.apply(T,piece.exit);}
  }else{
   polygon=domain.domain.map(z=>ISO.apply(T,z));piece=geodesicPieceInDomain(base,base.endpoints[0],base.endpoints[1],polygon,forced,!!o.axisFallback);entry=piece?.entry;exit=piece?.exit;
  }
  if(piece?.vertex){error='The geodesic meets a domain vertex; wrapping is undefined there. Use an axis word instead.';break;}
  if(!piece){error='The geodesic left the domain without a paired exit.';break;}
  const inverse=ISO.inverse(T),a=ISO.apply(inverse,entry),b=ISO.apply(inverse,exit),geo=H.geodesicFromPoints(a,b),length=H.dist(a,b);
  pieces.push({a,b,geo,length,points:H.geodesicSegmentSamples(geo,a,b,24),entrySide:piece.entrySide,exitSide:piece.exitSide});
  if(o.axisFallback&&Number.isFinite(source.length)&&Math.abs(length-source.length)<1e-8)return wrappedSuccess(o,pieces,[],source.transform,{traceLength:source.length,pieceLength:length});
  const gen=by.get(piece.exitSide);if(!gen){error='The geodesic crossed an unpaired domain side.';break;}
  const stepMap=ISO.inverse(gen.map);crossings.push({side:piece.exitSide,partner:gen.target,index:gen.index,map:stepMap});T=ISO.compose(T,stepMap);
  const candidate=closureCandidate(base,pieces,T);if(candidate.valid)return wrappedSuccess(o,pieces,crossings,T,candidate);
  forced={point:exit,side:gen.target};
 }
 if(o.mode==='matrixAxis')return matrixAxisLiftResult(o,source);
 return{kind:'wrapped',ok:false,closed:false,pieces,crossings,error:error||`The geodesic did not close after ${cap} pieces.`};
}
function wrappedSuccess(o,pieces,crossings,closure,candidate){
 const length=candidate.pieceLength,liftBranches=[];
 if(o.lifts){const domain=resolve(o.parents[1]),by=HyperDomain.augmentPairs(domain.domain,domain.pairs.map(pair=>({...pair,map:groupWordMap(pair,domain.domain)}))),levels=HyperDomain.genericLayers(domain.domain,[...by.values()],Math.max(1,Math.min(4,o.liftLayers||2)));for(const rec of levels.flat().slice(1))for(const piece of pieces){const a=ISO.apply(rec.T,piece.a),b=ISO.apply(rec.T,piece.b),geo=H.geodesicFromPoints(a,b);liftBranches.push(H.geodesicSegmentSamples(geo,a,b,24));}}
 return{kind:'wrapped',ok:true,closed:true,pieces,crossings,word:crossings.map(x=>x.index),length,traceLength:candidate.traceLength,closure,lengthError:Math.abs(length-candidate.traceLength),label:o.word||'',showLength:o.showLength!==false,lifts:!!o.lifts,liftBranches,axisFallback:!!o.axisFallback};
}
function groupWordMap(pair,polygon,invert=false){const a=polygon[pair.source],b=polygon[(pair.source+1)%polygon.length],c=polygon[pair.target],d=polygon[(pair.target+1)%polygon.length],map=ISO.pairMap(a,b,d,c,false);return invert?ISO.inverse(map):map;}
function axisFromWord(domainId,input){
 const domain=resolve(domainId);if(!domain||domain.kind!=='domain')throw Error('Choose a fundamental domain.');
 const parsed=parseGroupWord(domain,input),info=ISO.info(parsed.transform);if(info.kind!=='hyperbolic')throw Error('The element is '+info.kind+'; no translation axis.');
 const[a,b,c,d]=info.matrix.flat(),roots=[];if(Math.abs(c)<1e-14){roots.push(H.C(1,0));if(Math.abs(d-a)>1e-14)roots.push(H.fromUhp(H.C(b/(d-a),0)));}
 else{const disc=Math.sqrt(Math.max(0,(d-a)*(d-a)+4*b*c));for(const x of[(a-d+disc)/(2*c),(a-d-disc)/(2*c)])roots.push(H.fromUhp(H.C(x,0)));}
 if(roots.length!==2)throw Error('Could not determine the axis endpoints.');return{geo:H.geodesicFromPoints(roots[0],roots[1]),word:parsed.normalized,transform:parsed.transform,length:info.length};
}
function parseGroupWord(domain,text){
 const tokens=String(text||'').trim().split(/\s+/).filter(Boolean);if(!tokens.length)throw Error('Enter a word in the generators.');let transform=ISO.identity(),signed=[];
 for(const token of tokens){const m=/^(-?)([A-Za-z]|\d+)(?:⁻¹|\^-1|\^\{-1\})?$/.exec(token);if(!m)throw Error('Cannot parse generator '+token+'.');const base=m[2];let index;if(/^[A-Za-z]$/.test(base)){index=base.toLowerCase().charCodeAt(0)-96;}else index=Number(base);const pair=domain.pairs[index-1];if(!pair)throw Error('Unknown generator '+base+'.');const inverse=!!m[1]||base!==base.toLowerCase()||token.includes('⁻¹')||token.includes('^-1')||token.includes('^{-1}');signed.push(inverse?-pair.index:pair.index);transform=ISO.compose(transform,groupWordMap(pair,domain.domain,inverse));}
 let normalized=[...signed],g=/^g([2-6])$/.exec(domain.preset||'');if(g)normalized=HyperDomain.normalForm(normalized,Number(g[1]));let normalTransform=ISO.identity();for(const k of normalized){const pair=domain.pairs[Math.abs(k)-1];normalTransform=ISO.compose(normalTransform,groupWordMap(pair,domain.domain,k<0));}return{transform:normalTransform,signed:normalized,normalized:normalized.map(k=>(k<0?'-':'')+Math.abs(k)).join(' ')};
}
function regularTilingResult(o){
 const p=objectNumber(o.p),q=objectNumber(o.q),domain=clipDomainPoints(o),turn=tilingRotation(o,domain),base=rotateTilingData(o.layers!==undefined?H.regularTiling(p,q,objectNumber(o.layers)):H.seedTessellation(p,q,o.depth),turn);
 if(!domain||domain.length<3||o.fillDomain===false)return base;
 const meets=tile=>geodesicPolygonsMeet(tile,domain),source=base.layers||[base.polygons],layers=source.map(layer=>layer.filter(meets));let depth=source.length;
 while(true){
  const expanded=rotateTilingData(H.regularTiling(p,q,depth+1),turn),next=expanded.layers?.[depth];if(!next)break;const kept=next.filter(meets);if(!kept.length)break;layers.push(kept);depth++;
 }
 return{...base,layers,polygons:layers.flat(),domainFill:true,domainFillLayers:layers.length,groupRotation:turn.angle};
}
function reflectionGroup(points,depth){let polys=[points],front=[points];const keys=new Set([points.map(p=>p.x.toFixed(5)+','+p.y.toFixed(5)).sort().join('|')]);for(let d=0;d<depth;d++){const next=[];for(const poly of front)for(let i=0;i<poly.length;i++){const mirror=poly.map(z=>H.reflectPoint(z,H.geodesicFromPoints(poly[i],poly[(i+1)%poly.length]))),key=mirror.map(p=>p.x.toFixed(5)+','+p.y.toFixed(5)).sort().join('|');if(!keys.has(key)){keys.add(key);polys.push(mirror);next.push(mirror);}}front=next;}return polys;}
// A measurement is only made when the picked objects can be measured together; a pick that cannot be measured
// reports in the status bar and leaves the scene alone (no object, nothing selected as pending agreement).
