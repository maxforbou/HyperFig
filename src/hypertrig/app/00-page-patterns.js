
// ==== Spec 3e: an asymptotic pair is angle 0 (or distance 0) on an intersecting (ultraparallel) pair. ====
// The page shows four base patterns by their number of ultraparallel pairs; the engine keeps its ten
// internal patterns. These two functions are the whole boundary between them.
const PAGE_PATTERNS=['III','IIU','IUU','UUU'];
const PAGE_FIGURE={III:'triangle',IIU:'quadrilateral',IUU:'pentagon',UUU:'hexagon'};
// The pair is asymptotic when its angle is exactly 0 (an intersecting pair) or its distance is exactly 0
// (an ultraparallel pair). A finite positive value on either keeps it ordinary.
const isZeroQuantity=v=>v!==null&&v!==undefined&&Number.isFinite(v)&&Math.abs(v)<1e-12;
function pageIdealSet(pagePattern,given,crossed){const ideal=new Set();(given||[]).forEach((v,i)=>{if(i>2)return;if(viewType(pagePattern,i)==='I'&&isZeroQuantity(v))ideal.add(i);if(viewType(pagePattern,i)==='U'&&isZeroQuantity(v))ideal.add(i);});return ideal;}
function viewType(pagePattern,k){return pagePattern[k];}
// A page pattern plus its ideal pairs is an internal pattern: zero angle or distance makes any vertex A.
function internalPattern(pagePattern,ideal){const isIdeal=k=>ideal&&typeof ideal.has==='function'?ideal.has(k):Array.isArray(ideal)?!!ideal[k]:false;return [...pagePattern].map((t,k)=>isIdeal(k)?'A':t).join('');}
// The engine's own pattern object for a type triplet the page produced (AII, IAI, ... are not in its list, but
// its laws only need the types). Named engine patterns are passed through.
