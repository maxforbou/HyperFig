// Figure naming follows the current data, including typed right angles.
// The figure's name (spec 3e) follows the internal pattern: an A vertex is an ideal pair of the page pattern.
function figureName(){const internal=internalOfPage(),base=idealFigureName(internal);return base;}
function pattern(){return pagePatternDef();}
// A pair fixed to 0 (ideal) has no free value; a side next to an ideal ultraparallel pair is infinite because
// the truncated figure has no such side. (Spec 3e.)
// Side a, b or c runs between the other two vertices (the engine's convention), so it is infinite when the ideal pair
// sits at vertex i+1 or i+2: the figure passes through that ideal vertex.
function fixedQuantity(i){const t=currentPattern;if(i<3)return idealPairs.has(i)?'0':null;
 const j=(i-3+1)%3,k=(i-3+2)%3;if(idealPairs.has(j)||idealPairs.has(k))return '∞';return null;}
function quantityName(i){return i<3?vertexNames[i]:sideNames[i-3];}
// Presets solve immediately; clear them before entering custom or symbolic data.
function clearInputs(){document.querySelectorAll('.quantity').forEach(input=>{input.value='';input.dataset.source='';input.disabled=false;});solutions=[];currentFigure=null;symbolicResult=null;renderSolutions();renderFormulas();renderFigure();}
function renderGtriPanelDiagram(){const host=$('gtriPanelDiagram'),name=internalOfPage();host.dataset.pattern=(window.crossedOn?'×':'')+name;try{host.innerHTML=GTRIDiagram.svg(name,!!window.crossedOn,{figure:currentFigure&&currentFigure.pattern===name?currentFigure:null});GTRIDiagram.bind(host,[...document.querySelectorAll('.quantity[data-gd-feature]')]);}catch(e){host.textContent=e.message;}}
function refreshPanel(){const previousQuantities=[...document.querySelectorAll('.quantity')].reduce((out,input)=>(out[input.dataset.i]=input.value,out),{});const p=pattern();$('dofText').textContent=`Fill exactly ${p.dof} of the six quantities.`;$('crossedState').textContent=window.crossedOn?'crossed figure':'';$('pairNames').textContent='Pairs: '+pairText.join(' · ')+' / sides: '+sideText.join(' · ');const host=$('quantityInputs');host.innerHTML='';
 for(let i=0;i<6;i++){const row=document.createElement('div');row.className='row';const fixed=fixedQuantity(i),name=quantityName(i);row.innerHTML=`<label for="q${i}">${name} <span class="hint">${i<3?pairText[i]:sideText[i-3]}</span></label><input id="q${i}" class="quantity" data-i="${i}" autocomplete="off" spellcheck="false" title="0 = asymptotic (ideal), π/2 = right angle">`;const input=row.lastChild;input.classList.add('vertex-value');input.dataset.gdFeature=GTRIDiagram.NAMES[i];row.classList.add('quantity-row');row.dataset.quantityIndex=String(i);
 if(i<3){const modes=document.createElement('span');modes.className='vertex-mode';modes.setAttribute('role','group');modes.setAttribute('aria-label',vertexNames[i]+' quantity mode');for(const[type,text]of[['I','Angle'],['U','Distance']]){const b=document.createElement('button');b.type='button';b.dataset.vertexMode=String(i);b.dataset.mode=type;b.textContent=text;b.title=type==='I'?'Intersecting sides; enter the angle (0 or π/2 also accepted)':'Ultraparallel sides; enter their common-perpendicular distance (0 also accepted)';b.setAttribute('aria-pressed',String(currentModeBase()[i]===type));b.classList.toggle('active',currentModeBase()[i]===type);b.onclick=()=>setVertexMode(i,type);modes.appendChild(b);}row.insertBefore(modes,input);}row.style.setProperty('--gd-color',i<3?'var(--accent)':'#1769aa');
  if(fixed){input.value=fixed;input.disabled=i>=3;}else{if(previousQuantities[i]!==undefined)input.value=previousQuantities[i];input.placeholder=i<3&&currentPattern[i]==='I'?'pi/3, 0, or pi/2':'acosh(2) or 0';}
  input.oninput=()=>{setPickerButton(null);input.dataset.source=input.value;let value=null;if(i<3&&input.value.trim()){try{value=evaluateFormula(input.value);}catch(e){}}
   if(i<3){const zero=value!==null&&Math.abs(value)<1e-12,right=value!==null&&Math.abs(value-Math.PI/2)<=1e-12&&currentPattern[i]==='I'&&!zero;if(zero!==idealPairs.has(i))setIdealPair(i,zero);if(right)rightAngles.add(i);else rightAngles.delete(i);}checkInputs();renderSolutions();renderIdentities();renderGtriPanelDiagram();};host.appendChild(row);}
 checkInputs();renderSolutions();renderIdentities();renderGtriPanelDiagram();}
function symbolicMode() {
  const result={active:false,count:idealPairs.size,names:0,values:Array(6).fill(null),entries:Array(6).fill(null)};
  for(const input of document.querySelectorAll('.quantity')){
    const i=Number(input.dataset.i),text=input.value.trim();
    if(!text||fixedQuantity(i))continue;
    try{result.values[i]=evaluateFormula(text);result.count++;}catch(e){if(GTRISymbolic.parseName(text)){result.names++;result.entries[i]={kind:'symbol',name:text,value:text};result.count++;}}
  }
  for(const k of idealPairs)result.entries[k]={kind:'number',text:'0',value:0};
  result.active=result.count===3&&result.names>0;
  return result;
}
function symbolicGiven(){const mode=symbolicMode(),given=Array(6).fill(null);for(let i=0;i<6;i++){if(mode.entries[i])given[i]=mode.entries[i];else if(mode.values[i]!==null)given[i]={kind:'number',text:document.querySelector(`#q${i}`).value,value:mode.values[i]};else if(idealPairs.has(i))given[i]={kind:'number',text:'0',value:0};}return given;}
function renderFormulas(){
  const mode=symbolicMode(),host=$('formulas'),heading=$('formulasHeading');host.hidden=!mode.active;heading.hidden=!mode.active;$('solutionsHeading').hidden=mode.active;$('solutions').hidden=mode.active;$('solveBtn').textContent=mode.active?'Solve formulas':'Solve and draw';$('openHyperFig').disabled=mode.active;host.replaceChildren();symbolicResult=null;if(!mode.active)return;
  const data=symbolicGiven();let result;try{result=GTRISymbolic.solve(enginePatternFor(internalOfPage()),!!window.crossedOn,data);}catch(e){result={ok:false,error:e.message};}symbolicResult=result;
  $('status').className=result.ok?'ok':'error';$('status').textContent=result.ok?'Symbolic formulas; enter numbers to draw.':result.error;
  if(!result.ok){host.textContent=result.error;currentFigure=null;return;}
  const labels=GTRISymbolic.texNames;
  result.branches.forEach((branch,index)=>{
    const div=document.createElement('div');div.className='solution formula-branch';div.dataset.branch=String(index+1);
    const order=document.createElement('div');order.className='hint formula-order';if(result.branches.length>1)order.append(document.createTextNode(`Branch ${index+1} of ${result.branches.length}: `));
    branch.order.forEach((i,k)=>{order.append(document.createTextNode(k?', then ':'first '));const math=document.createElement('span');math.dataset.quantity=String(i);katex.render(labels[i],math,{throwOnError:false});order.appendChild(math);});div.appendChild(order);
    if(branch.definitions?.length){const definitions=document.createElement('div');definitions.className='formula-definitions';katex.render(branch.definitions.map(d=>d.tex).join(',\\qquad '),definitions,{displayMode:true,throwOnError:false});div.appendChild(definitions);}
    branch.rows.forEach(row=>{
      const item=document.createElement('div');item.className='identity formula-row';
      const math=document.createElement('span');const latex=row.transformTex+'\\qquad '+row.inverseTex;katex.render(latex,math,{displayMode:true,throwOnError:false});
      item.appendChild(math);
      const copy=document.createElement('button');copy.textContent='Copy LaTeX';copy.onclick=()=>copyText((branch.definitions||[]).map(d=>d.tex).concat(latex).join('\\qquad '),copy);item.appendChild(copy);div.appendChild(item);
    });
    if(index===0&&branch.linearLimit){const limit=document.createElement('div');limit.className='formula-condition';limit.textContent='Linear limiting case: ';katex.render(branch.linearLimit.tex,limit,{displayMode:false,throwOnError:false});div.appendChild(limit);}
    if(branch.condition){const condition=document.createElement('div');condition.className='formula-condition';condition.textContent='valid when ';const math=document.createElement('span');condition.appendChild(math);katex.render(branch.condition,math,{displayMode:false,throwOnError:false});div.appendChild(condition);}
    const full=branch.rows.map(row=>row.expandedTex||row.inverseTex).join('\\qquad ');
    if(full.length<1800){
      const details=document.createElement('details');details.className='formula-full';
      const summary=document.createElement('summary');summary.textContent='Fully substituted form';details.appendChild(summary);
      const copy=document.createElement('button');copy.textContent='Copy LaTeX';copy.onclick=()=>copyText(full,copy);
      const all=document.createElement('div');katex.render(full,all,{displayMode:true,throwOnError:false});
      details.append(all,copy);div.appendChild(details);
    }
    if(!branch.rows.length){const note=document.createElement('div');note.className='hint';note.textContent='The given quantities determine this figure; no free side quantities remain.';div.appendChild(note);}
    host.appendChild(div);
  });
  currentFigure=null;
}
function numericInputs(allowPartial=false){const values=Array(6).fill(null),strings=Array(6).fill(null);for(const i of idealPairs)values[i]=0,strings[i]='0';for(const input of document.querySelectorAll('.quantity')){const i=Number(input.dataset.i),text=input.value.trim();if(!text||fixedQuantity(i))continue;try{values[i]=evaluateFormula(text,i<3&&pattern().types[i]==='I');strings[i]=text;input.style.borderColor='';}catch(e){input.style.borderColor='#b42318';if(!allowPartial)throw Error(`${quantityName(i)}: ${e.message}`);}}return {values,strings};}
function checkInputs(){const p=pattern(),mode=symbolicMode();let count=idealPairs.size;count=mode.count;for(const input of document.querySelectorAll('.quantity')){const i=Number(input.dataset.i);if(!fixedQuantity(i)&&!input.value.trim())input.disabled=count>=p.dof;}if(count===p.dof&&!mode.active){const r=pageSolve(currentPattern,idealPairs,numericInputs(true).values,!!window.crossedOn);solutions=(r.solutions||[]).map(x=>solutionForPage(x,currentPattern,idealPairs));}else solutions=[];$('dofText').textContent=`Fill exactly ${p.dof}: ${count} entered.`;renderFormulas();if(mode.active)renderFigure();}
