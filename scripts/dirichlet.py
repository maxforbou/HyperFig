"""Dirichlet domain of a surface group Gamma = ker(Delta(p,q,r) -> G), G given by Conder's relators.
Usage: py dirichlet.py p q r "relator; relator; ..."   (relators in x, y, z; x y z = 1 implied)"""
import sys, math, cmath, itertools, re
import numpy as np

def parse(rel):
    # Products, parenthesised subwords and integer powers, including (y*z^-2)^2.
    toks=re.findall(r'[xyz]|\^-?\d+|\(|\)', rel.replace('*',' '))
    if not toks: return []
    pos=0
    def sequence():
        nonlocal pos
        out=[]
        while pos<len(toks) and toks[pos]!=')':
            t=toks[pos]
            if t=='(':
                pos+=1; w=sequence()
                if pos>=len(toks) or toks[pos]!=')': raise ValueError('unclosed parenthesis')
                pos+=1
            else:
                w=[(t,1)]; pos+=1
            if pos<len(toks) and toks[pos].startswith('^'):
                e=int(toks[pos][1:]); pos+=1
                if e<0: w=[(g,-s) for g,s in reversed(w)]
                w=w*abs(e)
            out+=w
        return out
    ans=sequence()
    if pos!=len(toks): raise ValueError('unexpected parenthesis')
    return ans

def todd_coxeter(gens, rels, maxc=100000):
    # coset enumeration of the trivial subgroup (HLT). gens: names; returns permutation tables
    inv={}
    cols=[(g,1) for g in gens]+[(g,-1) for g in gens]
    idx={c:i for i,c in enumerate(cols)}
    def ix(g,e): return idx[(g,e)]
    def ixinv(g,e): return idx[(g,-e)]
    table=[[None]*len(cols)]
    p=list(range(1))  # union-find
    def find(a):
        while p[a]!=a:
            p[a]=p[p[a]]; a=p[a]
        return a
    def new(c,col):
        n=len(table); table.append([None]*len(cols)); p.append(n)
        table[c][col]=n; g,e=cols[col]; table[n][ixinv(g,e)]=c
        return n
    queue=[]
    def coinc(a,b):
        q=[(a,b)]
        while q:
            a,b=q.pop(); a,b=find(a),find(b)
            if a==b: continue
            if b<a: a,b=b,a
            p[b]=a
            for col in range(len(cols)):
                t=table[b][col]
                if t is None: continue
                g,e=cols[col]; table[t][ixinv(g,e)]=None if find(t)==b else table[t][ixinv(g,e)]
                ta=table[a][col]
                if ta is None:
                    table[a][col]=t; table[t][ixinv(g,e)]=a
                else:
                    q.append((ta,t))
    def scan(c,rel):
        f=c; i=0; b=c; j=len(rel)-1
        while True:
            while i<=j and table[find(f)][ix(*rel[i])] is not None:
                f=find(table[find(f)][ix(*rel[i])]); i+=1
            if i>j:
                if find(f)!=find(b): coinc(f,b)
                return
            while j>=i and table[find(b)][ixinv(*rel[j])] is not None:
                b=find(table[find(b)][ixinv(*rel[j])]); j-=1
            if j<i:
                coinc(f,b); return
            if i==j:
                g,e=rel[i]; f=find(f); b=find(b)
                table[f][ix(g,e)]=b; table[b][ixinv(g,e)]=f; return
            new(find(f),ix(*rel[i]))
    c=0
    while c<len(table):
        if find(c)==c:
            for rel in rels:
                if find(c)!=c: break
                scan(c,rel)
            if find(c)==c:
                for col in range(len(cols)):
                    if table[find(c)][col] is None: new(find(c),col)
        c+=1
        if len(table)>maxc: raise RuntimeError('too many cosets')
    live=[c for c in range(len(table)) if find(c)==c]
    num={c:i for i,c in enumerate(live)}
    perms={}
    for g in gens:
        perms[g]=[num[find(table[c][ix(g,1)])] for c in live]
    return perms

def main(p,q,r,relstr):
    rels=[parse(s) for s in relstr.split(';') if s.strip()]
    perms=todd_coxeter(['x','y','z'],rels)
    n=len(perms['x']); print('group order',n)
    # triangle group: z rotation by 2pi/r about 0; x rotation by 2pi/p about a point; y = x^-1 z^-1
    # triangle with angles pi/p at A, pi/q at B, pi/r at C=0.
    # hyperbolic side lengths: cosh c (opposite C, between A and B) etc.
    a,b,c=math.pi/p,math.pi/q,math.pi/r
    dCA=math.acosh((math.cos(b)+math.cos(a)*math.cos(c))/(math.sin(a)*math.sin(c)))
    A=math.tanh(dCA/2)+0j
    def rotabout(z0,t):
        # rotation by angle t about z0 in disk: conj of rotation by Mobius taking z0 to 0
        T=np.array([[1,-z0],[-np.conj(z0),1]],dtype=complex)
        R=np.array([[cmath.exp(1j*t/2),0],[0,cmath.exp(-1j*t/2)]])
        M=np.linalg.inv(T)@R@T
        return M/np.sqrt(np.linalg.det(M))
    Z=rotabout(0j,2*math.pi/r)
    X=rotabout(A,2*math.pi/p)
    Y=np.linalg.inv(X)@np.linalg.inv(Z)   # xyz=1 -> y=x^-1 z^-1
    # check y order q
    Yq=np.linalg.matrix_power(Y,q); print('y^q ~ +-I:',np.allclose(Yq/Yq[0,0],np.eye(2),atol=1e-8))
    mats={'x':X,'y':Y,'z':Z,'X':np.linalg.inv(X),'Y':np.linalg.inv(Y),'Z':np.linalg.inv(Z)}
    pinv={g:[0]*n for g in 'xyz'}
    for g in 'xyz':
        for i,j in enumerate(perms[g]): pinv[g][j]=i
    act={'x':perms['x'],'y':perms['y'],'z':perms['z'],'X':pinv['x'],'Y':pinv['y'],'Z':pinv['z']}
    # BFS over Delta elements by images of a generic base point, keep kernel elements
    def apply(M,w): return (M[0,0]*w+M[0,1])/(M[1,0]*w+M[1,1])
    base=0.0+0j   # order-r point
    seen={}; frontier=[(np.eye(2,dtype=complex),0)]  # matrix, coset (identity coset 0)
    key=lambda M: (round(apply(M,0.123+0.0456j).real,9),round(apply(M,0.123+0.0456j).imag,9))
    seen[key(frontier[0][0])]=True
    kernel=[]
    R=0.999
    for depth in range(60):
        nf=[]
        for M,cs in frontier:
            for g in 'xyzXYZ':
                N=mats[g]@M  # left multiply? we want word growing: element = g * M
                N=M@mats[g]
                k=key(N)
                if k in seen: continue
                w=apply(N,0.123+0.0456j)
                if abs(w)>0.9995: continue
                seen[k]=True
                c2=act[g][cs]
                nf.append((N,c2))
                if c2==0: kernel.append(N)
        frontier=nf
        if not nf: break
    print('kernel elements found',len(kernel))
    # Dirichlet domain at base 0: half-planes. In Klein model, bisector of 0 and g(0) is a straight line.
    pts=[]
    for N in kernel:
        w=apply(N,0j)
        if abs(w)<1e-9: continue   # stabilizer (shouldn't happen: torsion-free)
        d=2*math.atanh(abs(w))
        pts.append((d,w,N))
    pts.sort(key=lambda t:t[0])
    # Klein coords: k = 2z/(1+|z|^2). Bisector of 0 and point at hyperbolic distance d in direction u:
    # set of points with distance d/2 along u-direction projection: in Klein model line  <k,u> = tanh(d/2)
    lines=[]
    for d,w,N in pts[:400]:
        u=w/abs(w); lines.append((u,math.tanh(d/2),N,d))
    # polygon = {k: <k,u> <= h for all}; compute by incremental clipping of a big square
    poly=[complex(x,y) for x,y in ((-1,-1),(1,-1),(1,1),(-1,1))]
    used=[]
    for u,h,N,d in lines:
        newp=[];changed=False
        for i in range(len(poly)):
            P,Q=poly[i],poly[(i+1)%len(poly)]
            fp=(P*u.conjugate()).real-h; fq=(Q*u.conjugate()).real-h
            if fp<=1e-12: newp.append(P)
            if (fp<0)!=(fq<0) and abs(fp-fq)>1e-15:
                t=fp/(fp-fq); newp.append(P+t*(Q-P)); changed=True
            if fp>1e-12: changed=True
        if changed: used.append((u,h,N,d))
        poly=newp
    # drop near-duplicate vertices
    clean=[]
    for v in poly:
        if not clean or abs(v-clean[-1])>1e-9: clean.append(v)
    if abs(clean[0]-clean[-1])<1e-9: clean.pop()
    poly=clean
    # sides: which constraint is tight on each edge
    sides=[]
    for i in range(len(poly)):
        P,Q=poly[i],poly[(i+1)%len(poly)]; m=(P+Q)/2
        best=min(used,key=lambda t:abs((m*t[0].conjugate()).real-t[1]))
        sides.append(best)
    print('sides',len(poly))
    tokl=lambda k: k/(1+math.sqrt(max(0,1-abs(k)**2)))   # Klein -> Poincare
    verts=[tokl(k) for k in poly]
    # pairings: side with element N pairs with the side whose element is N^-1
    def same(A_,B_):
        Mx=A_/ (A_[0,0] if abs(A_[0,0])>1e-9 else 1); My=B_/(B_[0,0] if abs(B_[0,0])>1e-9 else 1)
        return np.allclose(Mx,My,atol=1e-7)
    pair=[]
    for i,(u,h,N,d) in enumerate(sides):
        Ni=np.linalg.inv(N); j=[k for k,s in enumerate(sides) if same(s[2],Ni)]
        pair.append(j[0] if j else None)
    # angles at vertices (Poincare): angle between incident geodesics = Klein-model formula hard; use small step
    def gangle(i):
        V=verts[i]; P=verts[i-1]; Q=verts[(i+1)%len(verts)]
        T=lambda z:(z-V)/(1-V.conjugate()*z)
        a1=cmath.phase(T(P)); a2=cmath.phase(T(Q))
        return (a1-a2)%(2*math.pi)
    angs=[gangle(i) for i in range(len(verts))]
    print('angle sum/2pi',sum(angs)/(2*math.pi),' area',(len(verts)-2)*math.pi-sum(angs))
    print('pairing',pair)
    print('side distances d(0,g0):',sorted(set(round(s[3],6) for s in sides)))
    print('VERTS', ' '.join('%.15f,%.15f'%(v.real,v.imag) for v in verts)); print('RADII', sorted(set(round(abs(v),15) for v in verts)), 'ARGS0', cmath.phase(verts[0])/math.pi)
    print('angles/pi',[round(a/math.pi,6) for a in angs])
    # systole: min translation length over kernel elements found
    tl=sorted(2*math.acosh(abs(np.trace(N/np.sqrt(np.linalg.det(N)))).real/2) for N in kernel if abs(np.trace(N/np.sqrt(np.linalg.det(N))))>2+1e-9)
    print('systole',tl[0],' count of lifts at systole', sum(1 for t in tl if abs(t-tl[0])<1e-7))
if __name__=='__main__':
    main(int(sys.argv[1]),int(sys.argv[2]),int(sys.argv[3]),sys.argv[4])
