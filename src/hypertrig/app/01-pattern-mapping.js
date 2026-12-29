function enginePatternForDisplay(types){if(types&&Array.isArray(types.types))return types;const name=[...types].join('');if(GTRI.patterns.find(p=>p.name===name))return name;
 return {name,types:[...types],ideal:[...types].filter(t=>t==='A').length,dof:3-[...types].filter(t=>t==='A').length,crossable:[...types].includes('U')};}
// Which engine figure draws a type triplet the engine does not name: keep the number of U vertices (the figure's
// U truncations depend only on those), and put the A's where the engine's named pattern has them.
// Which engine figure draws a type triplet the engine does not name: keep the number of U vertices (the U
// truncations depend only on those), and put the A's where the engine's named pattern has them. Named and all-A
// triplets map to themselves.
// Which engine figure draws a type triplet the engine does not name (IAI, AII, ...): the same number of U
// vertices, and its A's placed where the engine's pattern of that kind has them. Named triplets map to themselves.
const DISPLAY_FIGURE={III:'III',IIA:'IIA',IIU:'IAU',IAI:'IIA',IAA:'IAA',IAU:'IAU',IUI:'IAU',IUA:'IAU',IUU:'IUU',AII:'IIA',AIA:'IIA',AIU:'IAU',AAI:'IIA',AAA:'AAA',AAU:'AAU',AUI:'IAU',AUA:'AAU',AUU:'AUU',UII:'IAU',UIA:'IAU',UIU:'IUU',UAI:'IAU',UAA:'AAU',UAU:'AUU',UUI:'IUU',UUA:'AUU',UUU:'UUU'};
// The other way: what the page should show for an internal pattern (the engine's own A vertices are ideal pairs
// of the base page pattern with the same U count).
const INTERNAL_BASE={III:'III',IIA:'III',IAA:'III',AAA:'III',IIU:'IIU',IAU:'IIU',AAU:'IIU',IUU:'IUU',AUU:'IUU',UUU:'UUU'};
function pageBaseOfInternal(name){return INTERNAL_BASE[name]||name;}
function internalIdealSet(name){return new Set([...name].map((t,k)=>t==='A'?k:-1).filter(k=>k>=0));}
// The given data as the engine wants them for the internal pattern: zeros stay where the page entered them,
// ideal angles are 0 and sides adjacent to an ideal vertex are infinite (the engine fixes those itself).
function givenForInternal(internal,given){const out=Array.from({length:6},(_,i)=>given&&given[i]!==undefined?given[i]:null);
 for(const k of internalIdealSet(internal)){out[k]=0;}return out;}
// The page's view of an engine solution: the internal pattern's ideal vertices are shown as angle 0 / distance 0
// on the page pattern they came from, and the sides next to them as infinite.
function solutionForPage(sol,pagePattern,ideal){if(!sol)return sol;const q=sol.crossed?GTRI.displayQuantities(sol):[...(sol.quantities||[])];
 // Only the data explicitly marked ideal on the page replace a solved value. The figure pattern can be a named
 // representative for compatibility; its A positions must never move or zero a nonideal entered vertex.
 for(let k=0;k<3;k++){const pageType=pagePattern[k],isIdeal=ideal&&ideal.has?ideal.has(k):false;if(pageType==='I'&&isIdeal)q[k]=0;if(pageType==='U'&&isIdeal)q[k]=0;}
 // a side between two ideal vertices is infinite; the engine already reports that, this keeps it explicit
 for(let i=0;i<3;i++){const j=(i+1)%3,k=(i+2)%3;if(q[3+i]!==undefined&&Number.isFinite(q[3+i])&&((pagePattern[j]==='U'&&ideal.has(j))||(pagePattern[k]==='U'&&ideal.has(k))))q[3+i]=Number.isFinite(q[3+i])?q[3+i]:Infinity;}
 return {...sol,pagePattern,ideal:[...ideal],displayQuantities:q};}
// The figure's name follows the internal pattern (spec 3e): "triangle with one ideal vertex", "ideal triangle", ...
function idealFigureName(internal){const m={III:'intersecting triangle',IIA:'triangle with one ideal vertex',IAA:'triangle with two ideal vertices',AAA:'ideal triangle',IIU:'quadrilateral with two right angles',AAU:'quadrilateral with two ideal vertices',IAU:'quadrilateral with one ideal vertex and a right angle',IUU:'pentagon with one right angle',AUU:'pentagon with two ideal vertices',UUU:'orthogonal hexagon'};return m[internal]||m[DISPLAY_FIGURE[internal]]||'generalized triangle';}
// Numeric expression parser, outside the pure engine. Typed source strings are retained.
