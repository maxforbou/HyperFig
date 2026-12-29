function evaluateFormula(source,degreeAllowed=true){const original=String(source).trim(),degree=/deg$/i.test(original)||original.endsWith('°');if(degree&&!degreeAllowed)throw Error('Degree units are only allowed for angles');const text=original.replace(/deg$/i,'').replace(/°$/,'').replace(/π/g,'pi').replace(/∞/g,'Infinity'),tokens=[];let i=0;while(i<text.length){if(/\s/.test(text[i])){i++;continue;}let m=text.slice(i).match(/^(?:\d+(?:\.\d*)?|\.\d+)/);if(m){tokens.push(['num',Number(m[0])]);i+=m[0].length;continue;}m=text.slice(i).match(/^[A-Za-z]+/);if(m){tokens.push(['id',m[0].toLowerCase()]);i+=m[0].length;continue;}if('+-*/^(),'.includes(text[i])){tokens.push([text[i],text[i]]);i++;continue;}throw Error('Unexpected character '+text[i]);}tokens.push(['end','']);let at=0;const peek=t=>tokens[at][0]===t,take=t=>{if(!peek(t))throw Error('Expected '+t);return tokens[at++];};function primary(){if(peek('num'))return take('num')[1];if(peek('(')){take('(');const v=expr();take(')');return v;}if(peek('id')){const name=take('id')[1];if(name==='pi')return Math.PI;if(name==='e')return Math.E;const functions={sqrt:Math.sqrt,abs:Math.abs,exp:Math.exp,ln:Math.log,log:Math.log,sinh:Math.sinh,cosh:Math.cosh,tanh:Math.tanh,asinh:Math.asinh,acosh:Math.acosh,atanh:Math.atanh,arccosh:Math.acosh,arcosh:Math.acosh,arsinh:Math.asinh,arcsinh:Math.asinh,artanh:Math.atanh,arctanh:Math.atanh};if(name==='log'||name==='ln'){let a,b=Math.E;if(peek('(')){take('(');a=expr();if(peek(',')){take(',');b=expr();}take(')');}else a=unary();return Math.log(a)/Math.log(b);}if(!functions[name])throw Error('Unknown name '+name);let a;if(peek('(')){take('(');a=expr();take(')');}else a=unary();return functions[name](a);}throw Error('Expected a number, constant, or function');}function unary(){if(peek('+')){take('+');return unary();}if(peek('-')){take('-');return -unary();}return power();}function power(){const a=primary();return peek('^')?(take('^'),a**unary()):a;}function term(){let a=unary();while(peek('*')||peek('/')){const op=tokens[at++][0],b=unary();a=op==='*'?a*b:a/b;}return a;}function expr(){let a=term();while(peek('+')||peek('-')){const op=tokens[at++][0],b=term();a=op==='+'?a+b:a-b;}return a;}const value=expr();if(!peek('end'))throw Error('Unexpected token');if(!Number.isFinite(value))throw Error('Formula is not finite');return degree?value*Math.PI/180:value;}
const $=id=>document.getElementById(id);
const STORAGE_MIGRATIONS=[['hyperdraw.theme','hyperfig.theme']];
function migrateStorage(){try{for(const[oldKey,newKey]of STORAGE_MIGRATIONS){const value=localStorage.getItem(oldKey);if(value===null)continue;if(localStorage.getItem(newKey)===null)localStorage.setItem(newKey,value);localStorage.removeItem(oldKey);}}catch(e){}}
migrateStorage();
function preferredTheme(){try{const t=localStorage.getItem('hyperfig.theme');if(t==='dark'||t==='light')return t;}catch(e){}return window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}
let viewModel='poincare';
// Saved files keep the internal pattern (spec 3e) so older readers see the figure they know; the page
// pattern and its ideal pairs are the spec 3e view and are optional (version stays 1).
// pattern and its ideal pairs are added when the four-pattern UI produced them.
function serializeState(state){const out={version:1,pattern:state.pattern,crossed:!!state.crossed,given:state.given};
 if(state.pagePattern!==undefined)out.pagePattern=state.pagePattern;
 if(state.ideal!==undefined&&state.ideal.length)out.ideal=[...state.ideal];
 return JSON.stringify(out,null,2);}
let currentPattern='UUU',solutions=[],selected=0,currentFigure=null,decimals=6,lastSolve=null,symbolicResult=null;
// Spec 3e: pairs whose angle (I) or distance (U) the person set to 0; they are asymptotic and count as data.
let idealPairs=new Set();
function pagePatternOf(v){return PAGE_PATTERNS.includes(v)?v:'III';}
function internalOfPage(){return internalPattern(currentPattern,idealPairs);}
// ---- The page API used by the picker, the panel and the tests ----
// The engine's own pattern for a type triplet: its name when its list has one, else the same types as an object
// (AII, IAI, ... are not in the engine's ten, but its solver and laws only need the types).
function enginePatternFor(internal){const name=[...internal].join('');return {name,types:[...internal],ideal:[...internal].filter(t=>t==='A').length,dof:3-[...internal].filter(t=>t==='A').length,crossable:[...internal].includes('U')&&[...internal].includes('I')===false};} // A-only-figures are plain
function pageSolve(pagePattern,ideal,given,crossed){const internal=internalPattern(pagePattern,ideal);
 const enginePat=enginePatternFor(internal),isNamed=!!GTRI.patterns.find(x=>x.name===enginePat.name);
 const r=GTRI.solve(enginePat,!!crossed,givenForInternal(internal,given));
 // The compatibility view keeps its established representative name. Geometry and laws receive internalPattern,
 // the actual ordered definition: a representative such as IIA must never move AII's ideal vertex or side data.
 const figurePattern=isNamed?enginePat.name:DISPLAY_FIGURE[internal];
 return {...r,internal,pagePattern,figurePattern,solutions:(r.solutions||[]).map(x=>({...x,pattern:figurePattern,internalPattern:enginePat}))};}
// The page pattern's own shape (its U count); the number of data is always three (spec 3e).
function pagePatternDef(){const t=currentPattern,types=[...t],dof=3;return {name:t,types,dof,crossable:!!(GTRI.patterns.find(p=>p.name===t)||{}).crossable,idealPairs:[...idealPairs]};}
function idealOf(i){return idealPairs.has(i);}
function setIdealPair(i,on){if(on)idealPairs.add(i);else idealPairs.delete(i);}
// Right-angle data (spec 3d): vertex index -> true for a typed numerical π/2.
let rightAngles=new Set();
// Figure names by base pattern, plus the right-angle subcases (spec 3d) and how the pairs meet.
// The four page patterns (spec 3e) and what their figures are called; the internal names come from idealFigureName.
const BASE_FIGURE={III:'triangle',IIU:'quadrilateral with two right angles',IUU:'pentagon with one right angle',UUU:'orthogonal hexagon'};
const VERTEX_WORD={I:'intersect',A:'asymptotic',U:'ultraparallel'};
function patternDescription(name){return name+': '+[...name].map(c=>VERTEX_WORD[c]||c).join(' · ');}
const FIGURE_NAMES={III:'right triangle',IIA:'triangle with one ideal vertex and a right angle',IIU:'Lambert quadrilateral',IUU:'right-angled pentagon',IAU:'right angle with an ideal vertex'};
const pairText=['between b and c','between a and c','between a and b'],sideText=['side a','side b','side c'],vertexNames=['α','β','γ'],sideNames=['a','b','c'];
