function texMathValue(v,angle=false){if(!Number.isFinite(v))return '\\infty';const value=angle?fmtAngle(v,true).replace(/^\\frac\{([^{}]+)\}\{([^{}]+)\}$/,'$1/$2'):fmt(v);return String(value).replace(/\bln\b/g,'\\log ');}
function tikz(f,rotation=0){
 const point=p=>{const r=rotatePoint(p,rotation);return `(${r.x.toFixed(7)},${r.y.toFixed(7)})`;},path=(pts,style='',close=false)=>`\\draw[${style}] ${pts.map(point).join(' -- ')}${close?' -- cycle':''};`,texts=displayFigureTexts(f),layout=figureMeasurementPlacement(f,'poincare',151.1811,10.6667,.0625);
 const label=(key,text,style,at=null)=>{const q=at||layout.positions[key];return `\\node[${style}${['gtri side','gtri measure'].includes(style)?',fill=white,inner sep=1pt':''},anchor=center,font=\\footnotesize] at ${point(q)} {$${text}$};\n`;};
 let out='% HyperTrig generalized triangle\n\\documentclass[tikz,border=5pt]{standalone}\n\\tikzset{gtri side/.style={blue!65!black,line width=0.6pt},gtri construction/.style={gray,line width=0.4pt},gtri measure/.style={orange!80!black,line width=0.4pt},gtri boundary/.style={gray!55,line width=0.4pt}}\n\\begin{document}\n\\begin{tikzpicture}[scale=4,line cap=round,line join=round]\n\\draw[gtri boundary] (0,0) circle (1);\n';
 if(f.crossed){const region=figureRegionPath(f,(g,a,b)=>GTRIDiagram.placementGeoSamples(g,a,b,64));if(region.length)out+=`\\fill[blue!65!black,fill opacity=.16] ${region.map(point).join(' -- ')} -- cycle;\n`;}
 for(let i=0;i<3;i++){const g=f.geodesics[i];out+=path(geoSamples(g,g.a,g.b,96),'gtri construction,thin')+'\n'+`\\node[gtri construction,anchor=center,font=\\footnotesize] at ${point(g.a)} {$${sideNames[i]}$};\n`;}
 for(const arc of figureAngleArcs(f,.0625))out+=path(arc,'gtri side')+'\n';
 for(let k=0;k<3;k++)if(f.orthogeodesics[k]){const a=f.feet[k][0].point,b=f.feet[k][1].point;out+=path(geoSamples(f.orthogeodesics[k],a,b,48),'gtri measure,dashed')+'\n'+label(vertexNames[k],displayFigureTex(f,k),'gtri measure');}
 for(const side of f.sides)if(side.a&&side.b){out+=path(geoSamples(f.geodesics[side.line],side.a,side.b,64),'gtri side,thick')+'\n'+label(sideNames[side.line],displayFigureTex(f,side.line,true),'gtri side');}
 for(let k=0;k<3;k++)if(f.points[k]){const p=f.points[k];out+=`\\fill ${point(p)} circle (.008);\n`;if(f.pattern[k]==='I')out+=label(vertexNames[k],displayFigureTex(f,k),'gtri side',angleLabelPoint(f,k,'poincare',.0625,{scale:151.1811,fontSize:10.6667}));}
 for(const m of hyperRightAngleMarks(f))out+=path(m.points,'gtri measure')+'\n';
 out+='\\end{tikzpicture}\n\\end{document}\n';return out;
}
function tikzKlein(f,rotation=0){
 // Same exact construction as the picker and the page's Klein view: chords, polar chords for the U feet, filled corners.
 const R=q=>{const r=rotatePoint(q,rotation);return `(${r.x.toFixed(7)},${r.y.toFixed(7)})`;};
 const c=kleinConstruction(f);
 const seg=(A,B,style)=>`\\draw[${style}] ${R(A)} -- ${R(B)};\n`;
 const layout=figureMeasurementPlacement(f,'klein',105.8815,10.6667,.0625),label=(key,text,style,at=null)=>{const p=at||layout.positions[key];return p?`\\node[${style}${['gtri side','gtri measure'].includes(style)?',fill=white,inner sep=1pt':''},anchor=center,font=\\footnotesize] at ${R(p)} {$${text}$};\n`:'';};
 // The part of chord A-B inside the unit disk (Klein geodesic).
 const inside=(A,B)=>{const dx=B.x-A.x,dy=B.y-A.y,a=dx*dx+dy*dy;if(a<1e-14)return null;const b=2*(A.x*dx+A.y*dy),cc=A.x*A.x+A.y*A.y-1,disc=b*b-4*a*cc;if(disc<0)return null;const s=Math.sqrt(disc);return [{x:A.x+dx*(-b-s)/(2*a),y:A.y+dy*(-b-s)/(2*a)},{x:A.x+dx*(-b+s)/(2*a),y:A.y+dy*(-b+s)/(2*a)}];};
 let out='% HyperTrig generalized triangle\n\\documentclass[tikz,border=5pt]{standalone}\n\\tikzset{gtri side/.style={blue!65!black,line width=0.6pt},gtri construction/.style={gray,line width=0.4pt},gtri measure/.style={orange!80!black,line width=0.4pt},gtri boundary/.style={gray!55,line width=0.4pt}}\n\\begin{document}\n\\begin{tikzpicture}[scale=2.8,line cap=round,line join=round]\n% Klein model (projective)\n\\draw[gtri boundary] (0,0) circle (1);\n';
 for(const L of c.lines){const d=inside(L.a,L.b);if(d)out+=seg(d[0],d[1],'gtri construction,thick');}
 for(const v of c.H)if(v.type==='U'&&v.feet.length>=2){const d=inside(v.feet[0].x,v.feet[1].x);if(d)out+=seg(d[0],d[1],'gtri measure,line width=1.2pt');}
 if(c.corners.length>=3)out+=`\\draw[gtri side,thick,fill=blue!12] ${c.corners.map(R).join(' -- ')} -- cycle;\n`;
 for(const v of c.H){if(v.type==='U')continue;out+=v.type==='I'?`\\fill ${R(v.point)} circle (.03);\n`:`\\draw[gtri side] ${R(v.point)} circle (.03);\n`;}
 for(const v of c.H)if(v.type==='U'&&Math.hypot(v.h.x,v.h.y)<=2)out+=`\\draw[gtri side] (${R(v.h).slice(1,-1)}) ++(-.03,-.03) rectangle ++(.06,.06);\n`;
 for(let i=0;i<3;i++)out+=`\\node[gtri construction,anchor=center,font=\\footnotesize] at ${R(c.lines[i].a)} {$${sideNames[i]}$};\n`;
 for(const v of c.H)if(v.type==='U'&&v.feet.length>=2)out+=label(vertexNames[v.k],displayFigureTex(f,v.k),'gtri measure');
 for(const side of f.sides)if(side.a&&side.b)out+=label(sideNames[side.line],displayFigureTex(f,side.line,true),'gtri side');
 for(const m of hyperRightAngleMarks(f))out+='\\draw[gtri measure] '+m.points.map(kleinDisk).map(R).join(' -- ')+';\n';
 for(let k=0;k<3;k++)if(f.points[k]&&f.pattern[k]==='I')out+=label(vertexNames[k],displayFigureTex(f,k),'gtri side',angleLabelPoint(f,k,'klein',.0625,{scale:105.8815,fontSize:10.6667}));
 return out+'\\end{tikzpicture}\n\\end{document}\n';
}
// Saved files keep the internal pattern (spec 3e) so older readers see the figure they know; the page pattern
// and its ideal pairs ride along for the four-pattern UI.
function saveState(){const input=numericInputs(true),internal=internalOfPage();download('generalized-triangle.json',GTRI.serializeState({pattern:internal,pagePattern:currentPattern,ideal:[...idealPairs],crossed:!!window.crossedOn,given:input.strings}),'application/json');}
