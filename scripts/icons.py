"""Toolbar and model icons for HyperFig, drawn from exact hyperbolic geometry.

Usage: python scripts/icons.py          writes scripts/icons.json/source spans and rebuilds hyperfig.html
       python scripts/icons.py --check  exits 1 if hyperfig.html or icons.json is stale
node scripts/generate-icons.mjs [--check] applies or checks the same icons.json.
Style: 16x16 view box; inputs neutral (currentColor), the constructed result in the
accent colour (class "result"); fills are separate "sf" shapes so outlines stay unfilled.
"""
import cmath, math, json
def f(x): return f"{x:.2f}".rstrip('0').rstrip('.')
def P(z): return f"{f(z.real)} {f(z.imag)}"
# --- disk geometry in icon coordinates: centre O, radius R
def to_icon(w,O=8+8j,R=7): return O+R*complex(w.real,-w.imag)
def geo_arc(z1,z2,O=8+8j,R=7,move=True):
    """SVG path of the hyperbolic geodesic segment z1->z2 (unit disk coords)"""
    a,b=to_icon(z1,O,R),to_icon(z2,O,R)
    # solve Re(conj(c) z) = (|z|^2+1)/2
    A=[[z1.real,z1.imag],[z2.real,z2.imag]];rhs=[(abs(z1)**2+1)/2,(abs(z2)**2+1)/2]
    det=A[0][0]*A[1][1]-A[0][1]*A[1][0]
    s=("M"+P(a)) if move else ""
    if abs(det)<1e-9: return s+"L"+P(b)
    cx=(rhs[0]*A[1][1]-rhs[1]*A[0][1])/det; cy=(A[0][0]*rhs[1]-A[1][0]*rhs[0])/det
    c=complex(cx,cy); r=math.sqrt(abs(c)**2-1)
    cross=((z1-c).conjugate()*(z2-c)).imag
    sweep=0 if cross>0 else 1  # y flip reverses orientation
    return s+f"A{f(r*R)} {f(r*R)} 0 0 {sweep} "+P(b)
def poly(ws,**k):
    s=geo_arc(ws[0],ws[1],**k)
    for i in range(1,len(ws)): s+=geo_arc(ws[i],ws[(i+1)%len(ws)],move=False,**k)
    return s+"Z"
def reflect_in(z,z1,z2):
    A=[[z1.real,z1.imag],[z2.real,z2.imag]];rhs=[(abs(z1)**2+1)/2,(abs(z2)**2+1)/2]
    det=A[0][0]*A[1][1]-A[0][1]*A[1][0]
    if abs(det)<1e-9:
        u=(z2-z1)/abs(z2-z1); return z1+u*((z-z1)/u).conjugate()
    c=complex((rhs[0]*A[1][1]-rhs[1]*A[0][1])/det,(A[0][0]*rhs[1]-A[1][0]*rhs[0])/det); r2=abs(c)**2-1
    return c+r2/(z-c).conjugate()
def regular(p,q,rot=0):
    R=math.acosh(1/(math.tan(math.pi/p)*math.tan(math.pi/q))); r=math.tanh(R/2)
    return [r*cmath.exp(1j*(rot+2*math.pi*k/p)) for k in range(p)]
def tri(alpha,rot=math.pi/2):
    # equilateral triangle with angles alpha
    a=alpha; R=math.acosh(1/(math.tan(math.pi/3)*math.tan(a/2))); r=math.tanh(R/2)
    return [r*cmath.exp(1j*(rot+2*math.pi*k/3)) for k in range(3)]
def dot(x,y,r=1.15,acc=False): return f'<circle class="sf{" result" if acc else ""}" cx="{f(x)}" cy="{f(y)}" r="{f(r)}"/>'
def path(d,cls="st",extra=""):
    if extra==FILL: return f'<path class="sf result" d="{d}" fill-opacity=".22"/><path class="{cls}" d="{d}"/>'
    return f'<path class="{cls}" d="{d}"{extra}/>'
FILL="FILL"
DASH=' style="stroke-dasharray:1.6 1.6"'
def arrowhead(tip,direction,size=2.2,cls="st"):
    u=direction/abs(direction); n=u*1j
    a=tip-size*u+size*0.6*n; b=tip-size*u-size*0.6*n
    return path(f"M{P(a)}L{P(tip)}L{P(b)}",cls)
def ftri(c,s,rot,cls,fill=False):
    pts=[c+s*cmath.exp(1j*(rot+2*math.pi*k/3)) for k in range(3)]
    d="M"+"L".join(P(p) for p in pts)+"Z"
    return path(d,cls,FILL if fill else "")
I={}
_sel="M4 1.8L4 13.4L6.9 10.6L8.9 14.6L10.9 13.7L8.9 9.8L12.8 9.8Z"
I['select']=f'<path class="sf" d="{_sel}" fill-opacity=".15"/>'+path(_sel,"st")
I['point']=dot(8,8,2.3,True)+path("M8 2.5V4.3M8 11.7V13.5M2.5 8H4.3M11.7 8H13.5","st thin")
# point at given distance along a geodesic
I['atDistance']=(path("M1.5 11.5Q8 9.2 14.5 11.5","st thin")+dot(3.2,10.9)+dot(12.8,10.9,1.5,True)
  +path("M3.2 4.6V8.4M12.8 4.6V8.4","st thin")+path("M3.6 6.5H12.4","st result")
  +arrowhead(3.4+6.5j,-1,1.8,"st result")+arrowhead(12.6+6.5j,1,1.8,"st result"))
# geodesic through two points: arc
e1,e2=cmath.exp(1j*math.radians(200)),cmath.exp(1j*math.radians(40))
gc=None
I['geodesic']=path("M8 1A7 7 0 1 1 7.99 1","st thin")+path(geo_arc(e1,e2),"st result")+dot(5.62,8.59)+dot(9.7,6.23)
# two points on that geodesic: points of the arc at parameters
_c=complex(*[0,0])

# segment: only the piece between the two points
I['segment']=path("M3.2 12.2A13 13 0 0 1 12.8 4.6","st result")+dot(3.2,12.2)+dot(12.8,4.6)
# ray: from a point, through a second, to the boundary (ideal end shown on a piece of the boundary circle)
# ray: from the disk centre (bottom left) straight out to the boundary, which a piece of the boundary circle shows
I['ray']=(path("M14.78 7.51A13 13 0 0 0 8.49 1.22","st thin")+path("M3 13L12.19 3.81","st result")
  +dot(3,13)+dot(7.6,8.4))
# midpoint: symmetric arc, so the midpoint is its apex; equal ticks at the quarter points, normal to the arc
_r=14.0; _c=complex(8,10.4+_r-3.0)            # arc apex at (8, 10.4-3.0+...) below
_a=math.asin(5.6/_r)                           # half-angle: endpoints at x = 8 +- 6
_pt=lambda t: _c+_r*complex(math.sin(t),-math.cos(t))
_A,_B,_M=_pt(-_a),_pt(_a),_pt(0)
_tick=lambda t: (lambda q,n: f"M{P(q-0.95*n)}L{P(q+0.95*n)}")(_pt(t),complex(math.sin(t),-math.cos(t)))
I['midpoint']=(path(f"M{P(_A)}A{f(_r)} {f(_r)} 0 0 1 {P(_B)}","st")+dot(_A.real,_A.imag)+dot(_B.real,_B.imag)
  +path(_tick(-_a/2)+_tick(_a/2),"st thin")+dot(_M.real,_M.imag,1.45,True))
# perpendicular bisector
_r=14.0; _c=complex(8,10.8+_r-1.35); _a=math.asin(5.7/_r)
_pt=lambda t: _c+_r*complex(math.sin(t),-math.cos(t))
_A,_B,_M=_pt(-_a),_pt(_a),_pt(0)
_tick=lambda t: (lambda q,n: f"M{P(q-0.95*n)}L{P(q+0.95*n)}")(_pt(t),complex(math.sin(t),-math.cos(t)))
I['bisector']=(path(f"M{P(_A)}A{f(_r)} {f(_r)} 0 0 1 {P(_B)}","st")+dot(_A.real,_A.imag)+dot(_B.real,_B.imag)
  +path(_tick(-_a/2)+_tick(_a/2),"st thin")+path(f"M8 1.4V14.6","st result")
  +path(f"M8 {f(_M.imag-1.6)}H9.6V{f(_M.imag)}","st thin"))
# angle bisector
_V=2.5+13.1j; _t1=0.0; _t2=math.atan2(13.1-2.3,9.7-2.5); _tb=(_t1+_t2)/2
_ray=lambda t,L: _V+L*complex(math.cos(t),-math.sin(t))
_arc=lambda r,ta,tb: f"M{P(_ray(ta,r))}A{r} {r} 0 0 0 {P(_ray(tb,r))}"
_tk=lambda t,r: f"M{P(_ray(t,r-0.9))}L{P(_ray(t,r+0.9))}"
I['angleBisector']=(path(f"M{P(_V)}L{P(_ray(_t1,11.9))}M{P(_V)}L{P(_ray(_t2,12.9))}","st")+path(f"M{P(_V)}L{P(_ray(_tb,12.6))}","st result")
  +path(_arc(5.6,_t1,_tb)+_arc(5.6,_tb,_t2)+_tk(_tb/2,5.6)+_tk((_tb+_t2)/2,5.6),"st thin")+dot(_V.real,_V.imag,1.15))
# perpendicular from a point to a geodesic
I['perpendicular']=(path("M1.5 13A20 20 0 0 1 14.5 13","st")+path("M8 3V11.4","st result")
  +path("M8 9.4H10V11.3","st thin")+dot(8,3)+dot(8,11.4,1.1,True))
# common perpendicular of ultraparallel geodesics
I['commonPerp']=(path("M2.2 1.8A9 9 0 0 1 2.2 14.2","st")+path("M13.8 1.8A9 9 0 0 0 13.8 14.2","st")
  +path("M4.4 8H11.6","st result")+path("M4.25 6.2H6.2V8","st thin")+path("M11.75 6.2H9.8V8","st thin"))
# arc of a curve between two points
I['arc']=(path("M3.76 12.24A6 6 0 1 1 12.24 12.24","st result")+dot(3.76,12.24)+dot(12.24,12.24))
# circle with radius segment
I['circle']=path("M8 1.8A6.2 6.2 0 1 1 7.99 1.8","st result")+path("M8 8L12.4 3.6","st thin")+dot(8,8,1.2)+dot(12.4,3.6,1.1)
# hypercycle: boundary circle, base geodesic (diameter), equidistant arc through the same ideal points, distance segment
I['hypercycle']=(path("M8 1.2A6.8 6.8 0 1 1 7.99 1.2","st thin")+path("M1.2 8H14.8","st")
  +path("M1.2 8A8.16 8.16 0 0 1 14.8 8","st result")+path("M8 8V4.4","st thin",DASH)+path("M8 6.5H9.5V8","st thin"))
# horocycle tangent to the boundary at an ideal point
I['horocycle']=(path("M1.2 13.6H14.8","st thin")+path("M8 13.6A5.9 5.9 0 1 1 8.01 13.6","st result")+dot(8,13.6,1.2))
# polygon
pent=regular(5,4,math.pi/2); sc=5.9/abs(pent[0])
pts=[to_icon(w,8+8.6j,sc) for w in pent]
I['polygon']=path(poly(pent,O=8+8.6j,R=sc),"st result",FILL)+"".join(dot(p.real,p.imag,1.05) for p in pts)
# tessellation {5,4}: central pentagon + edge neighbours, scaled to fill
sq=regular(5,4,math.pi/2); nbs=[]
for i in range(5):
    a,b=sq[i],sq[(i+1)%5]; nbs.append([reflect_in(w,a,b) for w in sq])
TS=6.2/max(abs(w) for nb in nbs for w in nb)
t=path(poly(sq,R=TS),"st result")+"".join(path(poly(nb,R=TS),"st result") for nb in nbs)
I['tessellation']=path("M8 1A7 7 0 1 1 7.99 1","st thin")+t
# triangle tiling: (4,4,4) triangles, 8 around a vertex, checkerboard
a=math.pi/4; d=math.acosh((math.cos(a)+math.cos(a)**2)/math.sin(a)**2); r=math.tanh(d/2)
V=[r*cmath.exp(1j*(math.pi/8+2*math.pi*k/8)) for k in range(8)]; s=""
for k in range(8):
    s+=path(poly([0j,V[k],V[(k+1)%8]],R=6.9/r),"st result",FILL if k%2==0 else "")
I['triangleTiling']=s
I['tiling']=I['tessellation']  # one Tiling tool (round 105) keeps the {P,Q} drawing
# generalized triangle: right-angled hexagon = triangle with three truncated vertices;
# long sides solid (accent), short truncating sides dashed
def orth_circle(phi,t):
    c=(1+t*t)/(2*t); return cmath.exp(1j*phi)*c, (1-t*t)/(2*t)
def circ_inter(c1,r1,c2,r2):
    d=abs(c2-c1); a=(r1*r1-r2*r2+d*d)/(2*d); h=math.sqrt(max(r1*r1-a*a,0)); u=(c2-c1)/d; m=c1+a*u
    return [m+1j*u*h, m-1j*u*h]
def inside(ps): return min(ps,key=abs)
tL=0.44
longs=[orth_circle(math.radians(a),tL) for a in (270,30,150)]
shorts=[]
for k,phi in enumerate((330,90,210)):
    A,B=longs[k],longs[(k+1)%3]; u=cmath.exp(1j*math.radians(phi))
    C=1/(u.conjugate()*A[0]).real
    shorts.append((u*C,math.sqrt(C*C-1)))
V=[]
for k in range(3):
    V.append(inside(circ_inter(*longs[k],*shorts[k])))
    V.append(inside(circ_inter(*shorts[k],*longs[(k+1)%3])))
cen=sum(V)/6
HS=6.8/max(abs(v-cen) for v in V)
Vc=[v-cen for v in V]
gt=''
Oc=8+8j-HS*complex(cen.real,-cen.imag)
for i in range(6):
    long_side=(i%2==1)
    gt+=path(geo_arc(V[i],V[(i+1)%6],O=Oc,R=HS),"st result" if long_side else "st","" if long_side else ' style="stroke-dasharray:1.9 1.5"')
I['generalizedTriangle']=gt
# coordinate grid (polar)
g=path("M8 4.6A3.4 3.4 0 1 1 7.99 4.6","st result")+path("M8 1.4A6.6 6.6 0 1 1 7.99 1.4","st result")
for k in range(6):
    a=math.pi*k/3+math.pi/6; e=8+8j+6.6*cmath.exp(1j*a); g+=path(f"M8 8L{P(e)}","st thin")
I['coordinateGrid']=g+dot(8,8,1.1)
# fundamental domain: square with concave sides; side pairings a (single arrow), b (double arrow)
sq2=regular(4,8,math.pi/4); O=8+8j;R=9.4
fd=path(poly(sq2,O=O,R=R),"st result",FILL)
def side_mid(z1,z2):
    A=[[z1.real,z1.imag],[z2.real,z2.imag]];rhs=[(abs(z1)**2+1)/2,(abs(z2)**2+1)/2]
    det=A[0][0]*A[1][1]-A[0][1]*A[1][0]
    c=complex((rhs[0]*A[1][1]-rhs[1]*A[0][1])/det,(A[0][0]*rhs[1]-A[1][0]*rhs[0])/det); r=math.sqrt(abs(c)**2-1)
    return c-r*c/abs(c)
for i in range(4):
    a,b=sq2[i],sq2[(i+1)%4]; m=to_icon(side_mid(a,b),O,R)
    rad=m-O; u=rad*1j/abs(rad)            # tangent, counterclockwise on screen
    if i>=2: u=-u                          # opposite sides point the same way
    if i%2==0: fd+=arrowhead(m+u*1.0,u,2.1,"st")
    else: fd+=arrowhead(m+u*0.1,u,2.1,"st")+arrowhead(m+u*1.9,u,2.1,"st")
I['fundamental']=fd
# reflection in a geodesic
I['reflect']=(path("M8 1.5V14.5","st",DASH)+path("M2 12.5L6 12.5L6 4.5Z","st")+path("M14 12.5L10 12.5L10 4.5Z","st result",FILL))
# rotation about a point: arrow
c0=8+8.6j; r0=5.4; th0,th1=math.radians(-35),math.radians(215)
p0=c0+r0*complex(math.cos(th0),-math.sin(th0)); p1=c0+r0*complex(math.cos(th1),-math.sin(th1))
I['rotate']=dot(8,8.6,1.1)+path(f"M{P(p0)}A{r0} {r0} 0 1 0 {P(p1)}","st result")+arrowhead(p1,complex(-math.sin(th1),-math.cos(th1)),2.2,"st result")
I['translate']=(path("M1.3 14Q8 12.4 14.7 14","st thin",DASH)+path("M1.2 11.2L5.2 11.2L1.2 4.2Z","st")+path("M10.8 11.2L14.8 11.2L10.8 4.2Z","st result",FILL)
  +path("M4.6 3.2Q7.2 2.3 9.6 3.2","st result")+arrowhead(9.9+3.35j,1+0.35j,1.9,"st result"))
TXT=lambda s,x,y,size,cls='sf': f'<text class="{cls}" x="{x}" y="{y}" font-size="{size}" font-family="Georgia,Times New Roman,serif" font-style="italic" font-weight="bold" text-anchor="middle">{s}</text>'
I['newIsometry']=TXT('iso',6.0,13.0,5.6)+path("M12 1.8V7.2M9.3 4.5H14.7","st result")
I['applyIsometry']=TXT('iso',8,11.3,7.6)
I['measure']=(path("M2.6 10.2L10.2 2.6L13.4 5.8L5.8 13.4Z","st")+path("M5.3 7.5L6.7 8.9M7 5.8L8 6.8M8.7 4.1L10.1 5.5","st thin"))
I['text']=TXT('A',8,12.2,10.5,'sf')
I['label']=dot(4,12)+TXT('A',10.4,10.2,8.6,'sf result')
I['delete']=path("M2.6 4H13.4M6 4V2.4H10V4M4 4L4.9 14.2H11.1L12 4M6.6 6.6V11.8M9.4 6.6V11.8","st")
# models: polylines (the tests measure their curvature); boundary circles as <circle>
def geo_pts(z1,z2,n=30):
    A=[[z1.real,z1.imag],[z2.real,z2.imag]];det=A[0][0]*A[1][1]-A[0][1]*A[1][0]
    if abs(det)<1e-9: return [z1+(z2-z1)*k/n for k in range(n+1)]
    c=complex((A[1][1]-A[0][1])/det,(A[0][0]-A[1][0])/det) if abs(z1)>.999 and abs(z2)>.999 else None
    rhs=[(abs(z1)**2+1)/2,(abs(z2)**2+1)/2]
    c=complex((rhs[0]*A[1][1]-rhs[1]*A[0][1])/det,(A[0][0]*rhs[1]-A[1][0]*rhs[0])/det); r=math.sqrt(abs(c)**2-1)
    a1,a2=cmath.phase(z1-c),cmath.phase(z2-c); d=(a2-a1+math.pi)%(2*math.pi)-math.pi
    return [c+r*cmath.exp(1j*(a1+d*k/n)) for k in range(n+1)]
def poly_d(ps): return "M"+"L".join(P(p) for p in ps)
e=lambda deg: cmath.exp(1j*math.radians(deg))
RM=6.08; BOUND=f'<circle class="st thin" cx="8" cy="8" r="{RM}"/>'
g1,g2=(e(100),e(190)),(e(-140),e(5))
M={}
M['disk']=BOUND+"".join(path(poly_d([to_icon(z,R=RM) for z in geo_pts(*g)]),"st result") for g in (g1,g2))
M['klein']=BOUND+"".join(path(poly_d([to_icon(z,R=RM) for z in g]),"st result") for g in (g1,g2))
semi=lambda cx,r,n=30: [complex(cx-r*math.cos(math.pi*k/n),12-r*math.sin(math.pi*k/n)) for k in range(n+1)]
M['halfplane']='<path class="st thin" d="M1.8 12h12.4"/>'+path(poly_d(semi(5.4,3.4)),"st result")+path(poly_d(semi(9.6,4.4)),"st result")
M['band']=path("M1.8 4h12.4M1.8 12h12.4","st thin")+path("M1.8 5.2C6 5.2 10 10.8 14.2 10.8","st result")+path("M1.8 9C5 9 11 7.4 14.2 7.4","st result")

import os,re,sys,subprocess,shutil
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Non-tool buttons (replaced in source-owned HyperFig spans between their generated BUTTON ICON markers)
B={}
# Centre on selection: a point inside the disk moved to its centre
_P=11.4+4.6j; _C=8+8j; _u=(_C-_P)/abs(_C-_P); _tip=_C-_u*1.0
B['centreSelectionBtn']=(path("M8 1.7A6.3 6.3 0 1 1 7.99 1.7","st thin")+path("M7.1 8H8.9M8 7.1V8.9","st thin")
  +path(f"M{P(_P)}L{P(_tip)}","st result")+arrowhead(_tip,_u,1.7,"st result")+dot(_P.real,_P.imag,1.25))
# Unsnap: a point that stays off the line it is near (dashed gap to its foot)
_A,_Bp=2.2+12.8j,13.8+3.2j; _Q=4.2+3.4j; _d=(_Bp-_A)/abs(_Bp-_A); _foot=_A+_d*((_Q-_A)/_d).real
B['snapToggle']=(path(f"M{P(_A)}L{P(_Bp)}","st")+path(f"M{P(_Q)}L{P(_foot)}","st thin",DASH)+dot(_Q.real,_Q.imag,1.3,True))
# Move plane: an open hand (fingers as capsules, thumb to the left)
def _hand():
    xs=[5.6,7.9,10.2,12.5]; tops=[4.4,2.9,3.3,4.9]; r=1.1; low=[8.6,7.6,7.6,7.6]
    s=f"M{f(xs[0]-r)} 9.6"
    for i,(x,top) in enumerate(zip(xs,tops)):
        s+=f"V{f(top)}A{f(r)} {f(r)} 0 0 1 {f(x+r)} {f(top)}"
        s+=f"V{f(low[i+1] if i<3 else 9.4)}" if i<3 else "V9.6"
    s+="C13.6 12.2 12.2 14.6 9.6 14.6H8.1C6.6 14.6 5.6 13.9 4.8 12.8L2.7 10C2.1 9.2 3.1 8.2 3.9 8.8L4.5 9.6"
    return s
B['movePlaneBtn']=path(_hand(),"st")+path("M7.9 7.6V9.8M10.2 7.6V9.8","st thin")

data={'icons':I,'models':M,'buttons':B}
jtext=json.dumps(data,indent=1,ensure_ascii=False)+"\n"
tool_source='src/hyperfig/app/11-tools.js'
template_source='src/hyperfig/template/prefix.html'
source_paths=[tool_source,template_source]
source={name:open(os.path.join(ROOT,name),encoding='utf8',newline='').read() for name in source_paths}
out=dict(source)
_t=source[tool_source].index('const TOOLS = ['); tools=re.findall(r"\['(\w+)',",source[tool_source][_t:source[tool_source].index('];',_t)])
def js(s): return json.dumps(s,ensure_ascii=False)
block='/* BEGIN GENERATED HYPERBOLIC ICONS */\nconst GENERATED_ICONS={\n'+',\n'.join(f' {k}:{js(v)}' for k,v in I.items() if k in tools)+'\n};\n/* END GENERATED HYPERBOLIC ICONS */'
def replace_owned(begin,end,replacement):
    owners=[name for name in source_paths if begin in out[name]]
    if len(owners)!=1: raise RuntimeError('icon marker must have exactly one owning source: '+begin)
    name=owners[0]; text=out[name]
    if text.count(begin)!=1 or text.count(end)!=1 or text.index(end)<text.index(begin):
        raise RuntimeError('incomplete, duplicate or reversed icon markers in '+name)
    out[name]=text[:text.index(begin)]+replacement+text[text.index(end)+len(end):]
replace_owned(r'/* BEGIN GENERATED HYPERBOLIC ICONS */',r'/* END GENERATED HYPERBOLIC ICONS */',block)
for k,v in B.items():
    begin=f'<!-- GENERATED BUTTON ICON {k} -->'; end=f'<!-- END GENERATED BUTTON ICON {k} -->'
    replace_owned(begin,end,begin+v+end)
for k,v in M.items():
    begin=f'<!-- GENERATED MODEL ICON {k} -->'; end=f'<!-- END GENERATED MODEL ICON {k} -->'
    replace_owned(begin,end,begin+v+end)
jpath=os.path.join(ROOT,'scripts','icons.json')
def atomic_source_write(name,text):
    target=os.path.join(ROOT,name); temp=target+f'.{os.getpid()}.icons.tmp'
    try:
        with open(temp,'w',encoding='utf8',newline='') as handle: handle.write(text)
        os.replace(temp,target)
    finally:
        if os.path.exists(temp): os.unlink(temp)
def rebuild(check):
    node=os.environ.get('NODE') or shutil.which('node')
    if not node: raise RuntimeError('Node.js is required to assemble hyperfig.html')
    command=[node,os.path.join(ROOT,'scripts','build-hyperfig.mjs')]+(['--check'] if check else [])
    result=subprocess.run(command,cwd=ROOT,text=True,capture_output=True)
    if result.returncode:
        print((result.stderr or result.stdout).strip(),file=sys.stderr)
        return False
    return True
source_stale=any(out[name]!=source[name] for name in source_paths)
stale=source_stale or not os.path.exists(jpath) or open(jpath,encoding='utf8').read()!=jtext
if '--check' in sys.argv:
    stale=stale or not rebuild(True)
    print('stale' if stale else 'ok'); sys.exit(1 if stale else 0)
if stale:
    atomic_source_write('scripts/icons.json',jtext)
    for name in source_paths:
        if out[name]!=source[name]: atomic_source_write(name,out[name])
if not rebuild(False): sys.exit(1)
print(len([k for k in I if k in tools]),'tool icons,',len(M),'models')
