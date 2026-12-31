function mini(name){const types=[...name],colours=['A','B','C'],lines=['M8 46C12 18 20 8 30 5','M6 30C20 24 34 22 46 18','M10 6C22 16 32 32 40 46'],styles={V:'',I:'stroke-dasharray="2 3"',U:'stroke-dasharray="6 3"'};const body=lines.map((d,i)=>`<path d="${d}" fill="none" stroke="currentColor" stroke-width="1.4" ${styles[types[i]]}/>`).join('');return `<svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="22" fill="none" stroke="currentColor" stroke-width=".8" opacity=".35"/>${body}</svg>`;}
// Representative figures for the picker: angles about 1 rad, orthogeodesic lengths about 0.5.
// Representative figures per base pattern, chosen so the truncated figure is large and the hyperideal
// vertices lie at Klein radius about 1.2-1.5. (I = intersect: angle; A = asymptotic: ideal; U = ultraparallel: length.)
const SHOWCASE_DATA={III:['7/10','4/5','9/10'],IIA:['6/5','1','0'],IAA:['6/5','0','0'],AAA:['0','0','0'],IIU:['6/5','6/5','3/5'],IAU:['13/10','0','7/10'],AAU:['0','0','4/5'],IUU:['13/10','7/10','4/5'],AUU:['0','9/10','9/10'],UUU:['9/10','9/10','9/10']};
// Crossed icon data: chosen so GTRI.figure builds a genuinely crossed figure (f.crossed), found by searching the
// solver's own crossed solutions; the outline self-intersects (asserted in hypertrig.test.mjs, not a fallback).
// Each icon's Klein outline crosses itself close to the disk's centre into two comparable lobes (ratios .98,
// .95 and 1.00), each 8-11 px wide at picker size (~64 x 52): no hairline lobe on an edge.
// Crossed icon data, chosen so GTRI.figure builds a crossed figure, GTRI.classify calls the same data crossed, and the
// data the UI would enter (IIU: α, β, γ; IUU: α, β, γ) solve to the crossed solution drawn here. The Klein
// outline self-intersects; hypertrig.test.mjs asserts all of that, and iconFigure refuses anything else (no fallback).
const SHOWCASE_CROSSED={IIU:['2/25','pi-151/50','173/100'],IUU:['pi-3','2/25','173/100'],UUU:['17/25','203/100','17/25']};
const showcaseValues = (values) => values.map(evaluateFormula);
const ICON_CACHE=new Map();
function kpt(d){const r2=d.x*d.x+d.y*d.y;return{x:2*d.x/(1+r2),y:2*d.y/(1+r2)};}
// The engine's exact figure for a pattern from the representative data (crossed Gram for U-only patterns).
// The four page patterns have their own icon data; the engine's A patterns are used for internal names only.
function iconFigure(name,crossed){const key=name+(crossed?'/c':'/p');if(ICON_CACHE.has(key))return ICON_CACHE.get(key);
 if(crossed){const v=SHOWCASE_CROSSED[name];if(!v)throw Error(`no crossed figure for ${name}`);
  // No fallback: the icon must be a crossed figure or the error shows.
  const f=GTRI.figure({pattern:name,crossed:true,gramCrossed:true,vertices:showcaseValues(v.slice(0,3))});
  if(!f.crossed)throw Error(`${name} icon data do not give a crossed figure`);
  ICON_CACHE.set(key,f);return f;}
 const f=GTRI.figure({pattern:name,crossed:false,gramCrossed:false,vertices:showcaseValues(SHOWCASE_DATA[name].slice(0,3))});ICON_CACHE.set(key,f);return f;}
const LK=(a,b)=>a[0]*b[0]+a[1]*b[1]-a[2]*b[2];
const LCROSS=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
// Lorentz point of type h=-1, +1 or 0 (limit point), scaled to its canonical representative.
function lorentzScale(w,h){const L=LK(w,w),s=Math.sqrt(Math.abs(L));if(!(s>1e-12))return null;let q=w.map(x=>x/s);if(L<0&&q[2]<0)q=q.map(x=>-x);if(h===0&&q[2]<0)q=q.map(x=>-x);return q;}
function kl(Q){const t=Q[2];return t>1e-9?{x:Q[0]/t,y:Q[1]/t}:{x:Q[0],y:Q[1]};} // Klein coordinates (outer for hyperideal poles)
// Exact Klein construction, shared by the picker icons and the page's Klein view.
// I (intersect): vertex = crossing of its two geodesics. A (asymptotic): ideal point on the circle.
// U (ultraparallel): hyperideal pole h = dual/dual_z; its polar line x.h = 1 is the orthogeodesic (the feet).
function kleinIdealEnds(n){const a=n[0]/Math.hypot(n[0],n[1]),b=n[1]/Math.hypot(n[0],n[1]),h=n[2]/Math.hypot(n[0],n[1]),w=Math.sqrt(Math.max(0,1-h*h));return [{x:h*a-w*b,y:h*b+w*a},{x:h*a+w*b,y:h*b-w*a}];}
function lineChord(E){ // chord of x.h = 1 inside the disk, through its two boundary points, for a polar line h.x = 1
 const [A,B]=E,dx=B.x-A.x,dy=B.y-A.y;return {a:A,b:B};}
// The figure's polygon in disk coordinates, straight from the engine (no re-derivation here):
// side i runs on g_i from the corner of pair i+2 to the corner of pair i+1, so sides 0, 2, 1 chain around
// the figure. Consecutive duplicates are dropped (they occur at I vertices); at a U vertex the two points
// are the two feet and the segment between them is the orthogeodesic; at an A vertex both are the same
// ideal point.
function polygonDisk(f){const pts=[];for(const s of[0,2,1]){const sd=f.sides[s];if(!sd)return [];for(const q of[sd.a,sd.b]){if(!q)return [];const last=pts[pts.length-1];if(last&&Math.hypot(last.x-q.x,last.y-q.y)<1e-9)continue;pts.push({x:q.x,y:q.y});}}
 while(pts.length>1&&Math.hypot(pts[pts.length-1].x-pts[0].x,pts[pts.length-1].y-pts[0].y)<1e-9)pts.pop();return pts;}
// Exact Klein construction, shared by the picker icons, the page's Klein view and the TikZ Klein export.
// The polygon is the engine's; the drawing data (chords for the geodesics, poles of the U vertices for the
// dotted extensions and the markers) is read off it too.
function kleinConstruction(f){
 const p=GTRI.patterns.find(q=>q.name===f.pattern)||{name:f.pattern,types:[...f.pattern]},N=f.normals,dual=f.dual;
 const toDiskP=X=>{const t=X[2];return {x:X[0]/(1+t),y:X[1]/(1+t)};};
 const toKlein=x=>{const r2=x.x*x.x+x.y*x.y;return {x:2*x.x/(1+r2),y:2*x.y/(1+r2)};};
 const near=(A,B)=>Math.hypot(A.x-B.x,A.y-B.y)<1e-6;
 const lines=N.map((n,i)=>{const E=kleinIdealEnds(n);return {i,a:E[0],b:E[1]};});
 const corners=polygonDisk(f).map((q,i)=>({...toKlein(q),disk:q,index:i}));
 const H=[];
 for(let k=0;k<3;k++){
  const t=p.types[k];
  // Every marker comes from the same engine data as the polygon, so it sits on its corner by construction.
  if(t==='I'){const q=f.points[k];H.push({k,type:'I',point:toKlein(q)});}
  else if(t==='A'){let X=lorentzScale(dual[k],-1);if(!X){const fp=f.points[k];X=[fp.x,fp.y,1];}const t2=X[2]||1;H.push({k,type:'A',point:{x:X[0]/t2,y:X[1]/t2}});}
  else{const X=dual[k].slice(),t2=Math.abs(X[2])<1e-12?1:X[2],h={x:X[0]/t2,y:X[1]/t2},feet=[];
   // The two feet are consecutive on the polygon at this U vertex; take them from there, not from intersections.
   const disc=(f.feet&&f.feet[k])||[];
   for(const z of disc)feet.push({line:z.line,x:toKlein(z.point),onCorner:corners.find(c=>Math.hypot(c.x-toKlein(z.point).x,c.y-toKlein(z.point).y)<1e-9)||null});
   H.push({k,type:'U',h,feet});}
 }
 let area=0;if(corners.length>2)for(let i=0;i<corners.length;i++){const A=corners[i],B=corners[(i+1)%corners.length];area+=A.x*B.y-B.x*A.y;}
 if(area<0){corners.reverse();corners.forEach((c,i)=>c.index=i);}
 return {pattern:f.pattern,crossed:!!f.crossed,types:p.types,H,lines,corners};
}
// Draws one construction in the Klein model inside w x h; options steer the look for icons vs the page view.
function kleinBuildSVG(c,w,h,opt={}){
 const pts=[];
 for(const v of c.H){if(v.type!=='U')pts.push(v.point);else{v.feet.forEach(z=>pts.push(z.x));}}
 let R=opt.R||1.12;for(const q of pts){const r=Math.hypot(q.x,q.y);if(r>1.6)continue;R=Math.max(R,r<1?r*1.05:r*1.12);}R=Math.min(1.6,Math.max(1.08,R));
 if(opt.fitU)for(const v of c.H)if(v.type==='U')R=Math.max(R,Math.min(1.5,Math.hypot(v.h.x,v.h.y)*1.05));
 const S=(Math.min(w,h)/2/R)*(opt.zoom||1),cx=w/2+(opt.dx||0),cy=h/2+(opt.dy||0),T=q=>({x:cx+S*q.x,y:cy-S*q.y});
 // Clip a segment to |x|<1 (inside) and to the view (outside, dotted).
 const piece=(P,Q,mode)=>{if(!P||!Q)return'';const dx=Q.x-P.x,dy=Q.y-P.y,a=dx*dx+dy*dy;if(a<1e-14)return'';const b=2*(P.x*dx+P.y*dy),c=P.x*P.x+P.y*P.y-1,disc=b*b-4*a*c,ts=[0,1];if(disc>=0)for(const t of[(-b-Math.sqrt(disc))/(2*a),(-b+Math.sqrt(disc))/(2*a)])if(t>1e-5&&t<1-1e-5)ts.push(t);ts.sort((x,y)=>x-y);let out='';for(let i=0;i+1<ts.length;i++){const m=(ts[i]+ts[i+1])/2,x=P.x+dx*m,y=P.y+dy*m,r=Math.hypot(x,y);if(!Number.isFinite(r))continue;const inside=r<1;if(mode==='in'&&!inside)continue;if(mode==='out'&&(inside||r>R*1.02))continue;const A=T({x:P.x+dx*ts[i],y:P.y+dy*ts[i]}),B=T({x:P.x+dx*ts[i+1],y:P.y+dy*ts[i+1]});const st=mode==='out'?'stroke="currentColor" stroke-width=".8" opacity=".45" stroke-dasharray="2 2"':'stroke="currentColor" stroke-width="1" opacity=".7"';out+=`<line x1="${A.x.toFixed(2)}" y1="${A.y.toFixed(2)}" x2="${B.x.toFixed(2)}" y2="${B.y.toFixed(2)}" ${st}/>`;}return out;};
 let body='';
 // opt.icon: the picker's small figure - the drawing inside the disk only, no dotted extensions and no marks
 // for the hyperideal points outside it (the page's Klein view keeps both).
 for(const L of c.lines){body+=piece(L.a,L.b,'in')+(opt.icon?'':piece(L.a,L.b,'out'));}
 // Orthogeodesics: solid accent chord between the two feet, faint outside them.
 for(const v of c.H)if(v.type==='U'&&v.feet.length>=2){const A=v.feet[0].x,B=v.feet[1].x;body+=`<line x1="${T(A).x.toFixed(2)}" y1="${T(A).y.toFixed(2)}" x2="${T(B).x.toFixed(2)}" y2="${T(B).y.toFixed(2)}" stroke="var(--draw-accent)" stroke-width="1.4"/>`;}
 if(opt.grid!==false&&c.types.includes('U')){for(const v of c.H)if(v.type==='U')for(const f2 of v.feet){const A=f2.x;const d={x:v.h.x*0.001,y:v.h.y*0.001};} }
 const poly=c.corners;
 if(poly.length>=3){
  // Inside the disk the outline is shaded. A crossed outline shaded with the nonzero rule shows both lobes,
  // starlike fill (even-odd would only light one of them); the page's large view keeps even-odd.
  const rule=opt.icon?'nonzero':'evenodd';
  body+=`<polygon points="${poly.map(q=>{const t=T(q);return t.x.toFixed(2)+','+t.y.toFixed(2);}).join(' ')}" fill-rule="${rule}" fill="var(--draw-accent)" fill-opacity=".18" stroke="var(--draw-accent)" stroke-width="${opt.thick||1.3}" stroke-linejoin="round"/>`;}
 for(const v of c.H){if(opt.icon&&v.type==='U')continue;const t=T(v.point||v.h);
  if(v.type==='I')body+=`<circle cx="${t.x.toFixed(2)}" cy="${t.y.toFixed(2)}" r="1.9" fill="var(--draw-accent)"/>`;
  else if(v.type==='A')body+=`<circle cx="${t.x.toFixed(2)}" cy="${t.y.toFixed(2)}" r="2" fill="var(--panel)" stroke="var(--draw-accent)" stroke-width="1.2"/>`;
  else body+=`<rect x="${(t.x-2).toFixed(2)}" y="${(t.y-2).toFixed(2)}" width="4" height="4" fill="var(--panel)" stroke="var(--draw-accent)" stroke-width="1.2"/>`;}
 const c0=T({x:0,y:0});
 return `<circle cx="${c0.x.toFixed(2)}" cy="${c0.y.toFixed(2)}" r="${S.toFixed(2)}" fill="none" stroke="currentColor" stroke-width=".9" opacity=".75"/>${body}`;
}
function patternIconSVG(name,crossed=!!window.crossedOn){try{const f=iconFigure(name,!!crossed),c=kleinConstruction(f);return `<svg viewBox="0 0 64 52" aria-hidden="true">${kleinBuildSVG(c,64,52,{fitU:true,icon:true})}</svg>`;}catch(e){console.warn('icon',name,e);return mini(name);}}
function refreshPatterns(){for(const b of document.querySelectorAll('.pattern'))b.innerHTML=`${patternIconSVG(b.dataset.pattern)}<span class="pattern-name">${b.dataset.pattern}</span>`;}
// Tooltips: plain buttons name the figure; a crossed button says what is crossed, in the current wording.
const BUTTON_TITLE={III:'III: triangle (three intersecting pairs)',IIU:'IIU: quadrilateral with two right angles',IUU:'IUU: pentagon with one right angle',UUU:'UUU: orthogonal hexagon',
 '×IIU':'×IIU: crossed quadrilateral (the orthogeodesic crosses the third geodesic)','×IUU':'×IUU: crossed pentagon (the orthogeodesic crosses the third geodesic)','×UUU':'×UUU: crossed hexagon (one geodesic separates the other two)'};
function showDataPanel(){const panel=$('panel');panel.scrollTop=0;requestAnimationFrame(()=>{panel.scrollTop=0;});}
function buildPatterns(){for(const variant of PICKER_BUTTONS){const name=variant.replace('×',''),isCrossed=variant.startsWith('×');const b=document.createElement('button');b.className='pattern'+(variant===currentPicker?' active':'');b.dataset.pattern=variant;b.dataset.name=name;b.dataset.crossed=isCrossed?'1':'0';b.innerHTML=`${patternIconSVG(name,isCrossed)}<span class="pattern-name">${variant}</span>`;b.title=BUTTON_TITLE[variant]||`${variant}: ${BASE_FIGURE[name]||'generalized triangle'}`;b.setAttribute('aria-label',BUTTON_TITLE[variant]||variant);b.setAttribute('aria-pressed',variant===currentPicker?'true':'false');b.onclick=()=>{currentPattern=name;setCrossed(isCrossed);rightAngles.clear();idealPairs.clear();clearInputs();refreshPanel();const example=isCrossed?SHOWCASE_CROSSED[name]:SHOWCASE_DATA[name];document.querySelectorAll('.quantity').forEach(input=>{const value=example[Number(input.dataset.i)];input.value=value==null?'':String(value);input.dataset.source='preset';});solveAndDraw();setPickerButton((window.crossedOn?'×':'')+currentPattern);showDataPanel();};$('patterns').appendChild(b);}}
// The crossed variants are buttons of their own (design choice): III · IIU · ×IIU · IUU · ×IUU · UUU · ×UUU.
const PICKER_BUTTONS=['III','IIU','×IIU','IUU','×IUU','UUU','×UUU'];
function setPickerButton(variant){window.currentPicker=variant;for(const b of document.querySelectorAll('.pattern')){const on=b.dataset.pattern===variant;b.classList.toggle('active',on);b.setAttribute('aria-pressed',on?'true':'false');}}
function currentModeBase(){return currentPattern;}
function syncCrossedControl(){const row=$('crossedToggle');if(row)row.hidden=!currentModeBase().includes('U');if(!currentModeBase().includes('U'))window.crossedOn=false;$('crossed').checked=!!window.crossedOn;document.documentElement.dataset.crossed=window.crossedOn?'1':'0';}
function setCrossed(on){const changed=!!window.crossedOn!==!!on;window.crossedOn=!!on;if(changed){lastSolve=null;currentFigure=null;solutions=[];symbolicResult=null;}syncCrossedControl();$('crossedState').textContent=window.crossedOn?'crossed figure':'';checkInputs();renderSolutions();renderIdentities();renderGtriPanelDiagram();renderFigure();}
function setVertexMode(k,mode){if(k<0||k>2||!['I','U'].includes(mode))return;if(currentPattern[k]!==mode)setPickerButton(null);currentPattern=currentPattern.slice(0,k)+mode+currentPattern.slice(k+1);rightAngles.delete(k);lastSolve=null;currentFigure=null;solutions=[];syncCrossedControl();for(const b of document.querySelectorAll(`[data-vertex-mode="${k}"]`)){const on=b.dataset.mode===mode;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));}const input=$(`q${k}`);if(input){input.placeholder=mode==='I'?'pi/3, 0, or π/2':'acosh(2) or 0';input.title=mode==='I'?'Angle; 0 = ideal, π/2 = right angle':'Common-perpendicular distance; 0 = ideal';}checkInputs();renderSolutions();renderIdentities();renderGtriPanelDiagram();}
function modeBaseFromPattern(name){return [...String(name).replace('×','')].map(t=>t==='I'?'I':'U').join('');}
