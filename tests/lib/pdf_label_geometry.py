import json, math, re, subprocess, sys, xml.etree.ElementTree as ET
from pathlib import Path

NUM = r'[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?'
def centre(box):
    return ((box[0]+box[2])/2,(box[1]+box[3])/2)
def dist(a,b): return math.hypot(a[0]-b[0],a[1]-b[1])
def point_segment_distance(p,a,b):
    dx=b[0]-a[0]; dy=b[1]-a[1]
    if dx*dx+dy*dy<1e-18: return dist(p,a)
    t=max(0,min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy)))
    return math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)
def cross(a,b,c): return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
def intersects(a,b,c,d):
    c1=cross(a,b,c);c2=cross(a,b,d);c3=cross(c,d,a);c4=cross(c,d,b)
    if ((c1>1e-12 and c2<-1e-12) or (c1<-1e-12 and c2>1e-12)) and ((c3>1e-12 and c4<-1e-12) or (c3<-1e-12 and c4>1e-12)): return True
    for p,q,r in [(c,a,b),(d,a,b),(a,c,d),(b,c,d)]:
        if abs(cross(q,r,p))<1e-12 and min(q[0],r[0])-1e-12<=p[0]<=max(q[0],r[0])+1e-12 and min(q[1],r[1])-1e-12<=p[1]<=max(q[1],r[1])+1e-12: return True
    return False
def box_distance(box,a,b):
    if box[0]<=a[0]<=box[2] and box[1]<=a[1]<=box[3]: return 0.0
    if box[0]<=b[0]<=box[2] and box[1]<=b[1]<=box[3]: return 0.0
    corners=[(box[0],box[1]),(box[2],box[1]),(box[2],box[3]),(box[0],box[3])]
    edges=list(zip(corners,corners[1:]+corners[:1]))
    if any(intersects(a,b,c,d) for c,d in edges): return 0.0
    return min([point_segment_distance(a,c,d) for c,d in edges]+[point_segment_distance(b,c,d) for c,d in edges]+[point_segment_distance(c,a,b) for c in corners])

def paths(svg):
    root=ET.parse(svg).getroot(); out=[]
    parents={child:parent for parent in root.iter() for child in parent}
    for el in root.iter():
        ancestor=parents.get(el); inside_defs=False
        while ancestor is not None:
            if ancestor.tag.endswith('defs'):
                inside_defs=True
                break
            ancestor=parents.get(ancestor)
        if inside_defs: continue
        if not el.tag.endswith('path') or el.attrib.get('fill')!='none': continue
        if out and float(el.attrib.get('stroke-width','0'))<0.5: continue
        transform=el.attrib.get('transform','')
        m=re.match(r'matrix\(([^)]+)\)',transform)
        vals=[float(x) for x in re.findall(NUM,m.group(1))] if m else [1,0,0,1,0,0]
        if len(vals)!=6: vals=[1,0,0,1,0,0]
        a,b,c,d,e,f=vals
        def mapped(p): return (a*p[0]+c*p[1]+e,b*p[0]+d*p[1]+f)
        pts=[]
        for cmd,args in re.findall(r'([MLCZ])([^MLCZ]*)',el.attrib.get('d','')):
            nums=[float(x) for x in re.findall(NUM,args)]
            if cmd=='M':
                if len(nums)>=2: pts.append(mapped(nums[:2]))
            elif cmd=='L':
                if len(nums)>=2: pts.append(mapped(nums[:2]))
            elif cmd=='C' and len(pts) and len(nums)>=6:
                p0=pts[-1];p1=mapped(nums[0:2]);p2=mapped(nums[2:4]);p3=mapped(nums[4:6])
                for i in range(1,17):
                    t=i/16;u=1-t
                    pts.append((u**3*p0[0]+3*u*u*t*p1[0]+3*u*t*t*p2[0]+t**3*p3[0],u**3*p0[1]+3*u*u*t*p1[1]+3*u*t*t*p2[1]+t**3*p3[1]))
        if len(pts)>1: out.append(pts)
    return out

def nearest_path(box,geometries,skip_own=False,points=None,skip_model_boundary=False):
    best=(float('inf'),None)
    for i,path in enumerate(geometries):
        if skip_model_boundary and i==0: continue
        if skip_own and points:
            xs=[p[0] for p in path]; ys=[p[1] for p in path]
            if max(xs)-min(xs)<0.1 and min(ys)>=points['B'][1]-0.1 and max(ys)<=points['H'][1]+0.1: continue
        for a,b in zip(path,path[1:]):
            if skip_own and points and abs(a[0]-b[0])<0.1 and abs(a[0]-points['H'][0])<0.1 and min(a[1],b[1])>=points['B'][1]-0.1 and max(a[1],b[1])<=points['H'][1]+0.1: continue
            d=box_distance(box,a,b)
            if d<best[0]: best=(d,i)
    return best

def analyze(pdf):
    pdf=Path(pdf); stem=pdf.with_suffix('')
    subprocess.run(['pdftocairo','-svg',str(pdf),str(stem)+'.svg'],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    subprocess.run(['pdftotext','-bbox-layout',str(pdf),str(stem)+'.bbox.html'],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    root=ET.parse(str(stem)+'.bbox.html').getroot(); rows=[]
    for line in root.findall('.//{*}line'):
        words=[]
        for word in line.findall('.//{*}word'):
            box=tuple(float(word.attrib[k]) for k in ('xMin','yMin','xMax','yMax'))
            words.append((word.text or '',box))
        if words: rows.append(words)
    def box_of(words):
        return (min(w[1][0] for w in words),min(w[1][1] for w in words),max(w[1][2] for w in words),max(w[1][3] for w in words))
    def with_slash(words,box):
        candidates=[]
        for row in rows:
            for text,other in row:
                if text!='̸' or other[2]>box[0] or box[0]-other[2]>15: continue
                if other[3]<box[1]-2 or other[1]>box[3]+2: continue
                candidates.append(other)
        if not candidates: return box
        other=min(candidates,key=lambda b:box[0]-b[2])
        return (min(box[0],other[0]),min(box[1],other[1]),max(box[2],other[2]),max(box[3],other[3]))
    def measurement_words(words,start):
        # A PDF text line may contain several labels. Stop after this label's
        # value instead of extending its box to every following word.
        selected=[]
        for word in words[start:]:
            selected.append(word)
            texts=[w[0] for w in selected]
            if '=' not in texts: continue
            value=texts[texts.index('=')+1:]
            if value and (value[-1]!='π' or len(value)>1): break
        return selected
    named={}
    for words in rows:
        texts=[w[0] for w in words]
        if texts==['A','0']: named['o1']=('A0',box_of(words))
        elif texts==['H']: named['o2']=('H',box_of(words))
        elif texts==['B']: named['o3']=('B',box_of(words))
        elif texts==['P','1']: named['o4']=('P1',box_of(words))
        for i,text in enumerate(texts):
            if text=='H' and 'o2' not in named: named['o2']=('H',words[i][1])
            if text=='B' and 'o3' not in named: named['o3']=('B',words[i][1])
            if text=='P1' and 'o4' not in named: named['o4']=('P1',words[i][1])
            if text=='A' and i+1<len(words) and texts[i+1]=='0' and 'o1' not in named: named['o1']=('A0',box_of(words[i:i+2]))
            if text=='P' and i+1<len(words) and texts[i+1]=='1' and 'o4' not in named: named['o4']=('P1',box_of(words[i:i+2]))
            selected=None; oid=None
            if text=='d(H,': oid='o8'; selected=words[i:]
            elif text.startswith('area('): oid='o9'; selected=words[i:]
            elif text=='(A': oid='o10'; selected=words[i:]
            elif text=='(H;': oid='o11'; selected=words[i:]
            elif text=='(B;': oid='o12'; selected=words[i:]
            if selected:
                selected=measurement_words(words,i)
                box=box_of(selected)
                if oid in ('o10','o11','o12'): box=with_slash(selected,box)
                named[oid]=(text,box)
    if 'o4' not in named:
        for words in rows:
            for i,(text,box) in enumerate(words):
                if text=='P1':
                    named['o4']=('P1',box); break
                if text!='P': continue
                candidates=[]
                for other in rows:
                    for text2,box2 in other:
                        if text2=='1' and abs(box2[0]-box[2])<8 and abs(box2[1]-box[1])<8:
                            candidates.append(box2)
                if candidates:
                    sub=min(candidates,key=lambda b:(b[0]-box[2])**2+(b[1]-box[1])**2)
                    named['o4']=('P1',(box[0],min(box[1],sub[1]),max(box[2],sub[2]),max(box[3],sub[3])))
                    break
            if 'o4' in named: break
    assert all(f'o{i}' in named for i in [1,2,3,4,8,9,10,11,12]),(pdf,sorted(named))
    # Poppler reports font-line boxes. Reduce their vertical extent to a glyph
    # approximation; centre-based ownership and point offsets are unaffected.
    for oid,(text,box) in list(named.items()):
        cy=(box[1]+box[3])/2; half=(box[3]-box[1])*0.4
        named[oid]=(text,(box[0],cy-half,box[2],cy+half))
    s=Path(str(stem)+'.svg').read_text()
    points={}
    marks=[]
    for m in re.finditer(r'<path fill-rule="nonzero" fill="rgb\(0%, 0%, 0%\)" fill-opacity="1" d="([^"]+)"',s):
        values=[float(x) for x in re.findall(NUM,m.group(1))]
        xs=values[0::2]; ys=values[1::2]
        if xs and ys and max(xs)-min(xs)<5 and max(ys)-min(ys)<5:
            marks.append((float(re.match(r'M ([0-9.]+) ([0-9.]+)',m.group(1)).group(1)),float(re.match(r'M ([0-9.]+) ([0-9.]+)',m.group(1)).group(2))))
    assert len(marks)==3,(pdf,marks)
    for i,p in enumerate(marks):
        for j,q in enumerate(marks):
            if i<j and abs(p[0]-q[0])<0.1:
                if 'halfplane' in pdf.name:
                    points['A0']=p if p[1]>q[1] else q
                    points['H']=q if p[1]>q[1] else p
                    points['B']=next(marks[k] for k in range(3) if k not in (i,j))
                else:
                    points['H']=p if p[1]>q[1] else q
                    points['B']=q if p[1]>q[1] else p
                    points['A0']=next(marks[k] for k in range(3) if k not in (i,j))
    assert len(points)==3,(pdf,points)
    own={'o10':'A0','o11':'H','o12':'B','o1':'A0','o2':'H','o3':'B'}
    geometries=paths(str(stem)+'.svg')
    result={'file':pdf.name,'labels':{},'labelOverlaps':[]}
    for oid,(text,box) in named.items():
        c=centre(box); height=box[3]-box[1]
        row={'text':text,'box':box,'height':height}
        if oid in own:
            key=own[oid]; others=[k for k in points if k!=key]
            row['ownVertex']=key
            row['ownDistance']=dist(c,points[key])
            row['nearestOtherDistance']=min(dist(c,points[k]) for k in others)
        if oid in ['o1','o2','o3']:
            row['pointOffset']=dist(c,points[own[oid]])
            row['offsetLimit']=1.5*height
        nearest,index=nearest_path(box,geometries,skip_own=(oid=='o8'),points=points,skip_model_boundary=(oid!='o9'))
        row['lineDistance']=nearest; row['nearestPath']=index; row['lineContacts']=nearest<=0.05
        if oid in ['o10','o11','o12']:
            row['arcDistance']=nearest
            row['arcDistanceLimit']=height
        result['labels'][oid]=row
    ids=list(named)
    ink={}
    for oid,(text,box) in named.items():
        cy=(box[1]+box[3])/2; half=(box[3]-box[1])*0.15
        ink[oid]=(box[0],cy-half,box[2],cy+half)
    for i,a in enumerate(ids):
        for b in ids[i+1:]:
            A=ink[a];B=ink[b]
            if not (A[2]<=B[0] or B[2]<=A[0] or A[3]<=B[1] or B[3]<=A[1]): result['labelOverlaps'].append([a,b])
    result['failures']=[]
    for oid,row in result['labels'].items():
        if oid in ['o10','o11','o12']:
            if not row['ownDistance']<row['nearestOtherDistance']: result['failures'].append(oid+': ownership')
            if row['arcDistance']>row['arcDistanceLimit']+0.5: result['failures'].append(oid+': arc distance')
        if oid in ['o1','o2','o3'] and row['pointOffset']>row['offsetLimit']+0.5: result['failures'].append(oid+': point offset')
        if row['lineContacts']: result['failures'].append(oid+': line contact')
    if result['labelOverlaps']: result['failures'].append('label overlaps')
    return result

if __name__=='__main__':
    reports=[analyze(x) for x in sys.argv[1:]]
    print(json.dumps(reports,indent=2))
    if any(r['failures'] for r in reports): sys.exit(1)
