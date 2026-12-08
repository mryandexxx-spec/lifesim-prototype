"""W10 topology-only authoring experiment. NOT a runtime garment or coverage proof."""
import collections, copy, hashlib, io, json, math, pathlib, struct, urllib.request, zipfile

ROOT=pathlib.Path(__file__).resolve().parents[2]
OUT=ROOT/'artifacts'/'cas-template-w10'
LONG='male_sweater01'
SHORT='male_crewneck01'
def need(ok,why):
    if not ok: raise ValueError('W10 '+why)
def digest(b): return hashlib.sha256(b).hexdigest()
def check(b,r):
    need(len(b)==r['bytes'] and digest(b)==r['sha256'],'immutable input digest')
    return b
def unpack(raw):
    need(struct.unpack_from('<III',raw)==(0x46546c67,2,len(raw)),'GLB header')
    n,kind=struct.unpack_from('<II',raw,12)
    need(kind==0x4e4f534a,'JSON chunk')
    j=json.loads(raw[20:20+n])
    m,kind=struct.unpack_from('<II',raw,20+n)
    need(kind==0x004e4942 and 28+n+m==len(raw),'one BIN chunk')
    return j,raw[28+n:]
def pack(j,b):
    b=b+b'\0'*((-len(b))%4)
    h=json.dumps(j,separators=(',',':'),allow_nan=False).encode()
    h+=b' '*((-len(h))%4)
    return struct.pack('<III',0x46546c67,2,28+len(h)+len(b))+struct.pack('<II',len(h),0x4e4f534a)+h+struct.pack('<II',len(b),0x004e4942)+b
def accessor(g,i):
    j,b=g
    a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]
    need(v['buffer']==0 and 'sparse' not in a and not a.get('normalized',False),'dense source accessor')
    fmt={5123:'H',5125:'I',5126:'f'}[a['componentType']]
    n={'SCALAR':1,'VEC3':3}[a['type']]
    size=struct.calcsize('<'+fmt*n)
    stride=v.get('byteStride',size)
    off=v.get('byteOffset',0)+a.get('byteOffset',0)
    need(stride>=size and off+stride*(a['count']-1)+size<=v.get('byteOffset',0)+v['byteLength'],'accessor bounds')
    return [struct.unpack_from('<'+fmt*n,b,off+k*stride) for k in range(a['count'])]
def mesh(g,tri_count):
    j,b=g
    need(len(j['buffers'])==1 and len(j['meshes'])==1,'one garment mesh')
    m=j['meshes'][0];need(len(m['primitives'])==1,'one primitive')
    p=m['primitives'][0];need(p.get('mode',4)==4 and len(p['targets'])==26 and len(m['extras']['targetNames'])==26,'source morph topology')
    pos=accessor(g,p['attributes']['POSITION'])
    idx=[x[0] for x in accessor(g,p['indices'])]
    need(len(idx)==tri_count*3 and all(0<=i<len(pos) for i in idx),'source triangle count')
    need(all(math.isfinite(x) for v in pos for x in v),'finite positions')
    return p,pos,[tuple(idx[k:k+3]) for k in range(0,len(idx),3)]
def edge(a,b): return tuple(sorted((a,b)))
def edges(ids,tris,keys):
    out=collections.defaultdict(list)
    for i in ids:
        a,b,c=(keys[v] for v in tris[i])
        need(len({a,b,c})==3,'degenerate neutral triangle')
        for x,y in ((a,b),(b,c),(c,a)):out[edge(x,y)].append(i)
    return out
def one_component(graph,vertices):
    if not vertices:return False
    seen=set();todo=[next(iter(vertices))]
    while todo:
        v=todo.pop()
        if v in seen:continue
        seen.add(v);todo.extend(graph.get(v,()))
    return seen==set(vertices)
def face_connected(ed,ids):
    graph=collections.defaultdict(set)
    for owners in ed.values():
        if len(owners)==2:
            a,b=owners;graph[a].add(b);graph[b].add(a)
    return one_component(graph,ids)
def cycle(boundary):
    graph=collections.defaultdict(set)
    for a,b in boundary:graph[a].add(b);graph[b].add(a)
    if len(graph)<8 or not all(len(v)==2 for v in graph.values()) or not one_component(graph,set(graph)):return None
    start=min(graph);ring=[start];last=None;cur=start
    while True:
        nxt=min(v for v in graph[cur] if v!=last)
        if nxt==start:break
        if nxt in ring:return None
        ring.append(nxt);last,cur=cur,nxt
    return ring if len(ring)==len(graph) else None

lock_path=ROOT/'assets/cas-wardrobe-template-v4/lock.json'
lock=json.loads(lock_path.read_bytes())
need(lock['package']=='cas-wardrobe-template-v4','package identity')
need(lock['release']['sha256']=='6f736d9c81ccc2823d5e930b2844d7ff01daa661173ce3794b98b929b2883012','exact released v4 pin')
manifest_bytes=check(lock_path.with_name('manifest.json').read_bytes(),lock['manifest'])
manifest=json.loads(manifest_bytes)
with urllib.request.urlopen(lock['release']['url'],timeout=120) as response:
    raw=check(response.read(lock['release']['bytes']+1),{k:lock['release'][k] for k in ('bytes','sha256')})
with zipfile.ZipFile(io.BytesIO(raw)) as z:
    names=z.namelist()
    need(len(names)==len(set(names)) and set(names)==set(manifest['files'])|{'MANIFEST.json'},'exact package inventory')
    need(z.read('MANIFEST.json')==manifest_bytes,'exact embedded manifest')
    models={id:check(z.read('models/'+id+'-garment.glb'),manifest['files']['models/'+id+'-garment.glb']) for id in (LONG,SHORT)}
need(digest(models[LONG])=='b6deaf302ea8f3570cd1ada466fff6ed51acd0c9ef60f9f9e888253323111e9a','W06 corrected long master')
need(digest(models[SHORT])=='514c53c3aa2276ff099cabc2f9aec2c78baae2c9f2ec8fa750e44b2ced96b15c','W06 short master')
g=unpack(models[LONG]);p,pos,tris=mesh(g,2264)
_,shortpos,shorttris=mesh(unpack(models[SHORT]),1368)
# Weld only for topology diagnostics; never weld or resample runtime vertices.
weld={};keys=[]
for v in pos:keys.append(weld.setdefault(v,len(weld)))
wpos=list(weld)
all_ids=set(range(len(tris)));orig=edges(all_ids,tris,keys)
need(all(len(v)<=2 for v in orig.values()),'source nonmanifold')
need(face_connected(orig,all_ids),'source single connected shell')
long_used={i for t in tris for i in t};short_used={i for t in shorttris for i in t}
extents={s:(max(s*shortpos[i][0] for i in short_used),max(s*pos[i][0] for i in long_used)) for s in (-1,1)}
need(all(b-a>.10 for a,b in extents.values()),'master sleeve length distinction')
# Scan discrete existing edge contours in a frozen middle-sleeve band.
points={.35,.70}
for s,(a,b) in extents.items():
    points.update((s*v[0]-a)/(b-a) for v in pos if .35<(s*v[0]-a)/(b-a)<.70)
points=sorted(points)
fractions=sorted(((a+b)/2 for a,b in zip(points,points[1:])),key=lambda f:(abs(f-.5),f))
def select(s,f):
    a,b=extents[s];threshold=a+(b-a)*f
    ids={i for i,t in enumerate(tris) if all(s*pos[v][0]>threshold for v in t)}
    if not ids:return None
    ed=edges(ids,tris,keys)
    if not face_connected(ed,ids):return None
    if not any(len(owners)==1 and len(orig[e])==1 for e,owners in ed.items()):return None
    boundary=[e for e,owners in ed.items() if len(owners)==1 and len(orig[e])==2]
    ring=cycle(boundary)
    if ring is None:return None
    xs=[s*wpos[k][0] for k in ring]
    if min(xs)<=a+.01 or max(xs)>=b-.01 or max(xs)-min(xs)>.045:return None
    return ids,ring,threshold
picked=None
for f in fractions:
    l=select(-1,f);r=select(1,f)
    if l and r and not(l[0]&r[0]) and abs(len(l[0])-len(r[0]))<=2 and abs(len(l[1])-len(r[1]))<=2:
        picked=(f,l,r);break
need(picked is not None,'HOLD: no bilateral connected mid-sleeve contour in bounded band')
f,l,r=picked
removed=l[0]|r[0];retained=sorted(all_ids-removed)
need(1368<len(retained)<2264,'new distinct cut between qualified long and short')
re=edges(retained,tris,keys)
need(face_connected(re,set(retained)) and all(len(v)<=2 for v in re.values()),'retained manifold connected shell')
actual={e for e,v in re.items() if len(v)==1 and len(orig[e])==2}
expected={edge(v,ring[(i+1)%len(ring)]) for ring in (l[1],r[1]) for i,v in enumerate(ring)}
need(actual==expected,'exact two new cuff boundaries, no extra holes')
rep={}
for s,(_,ring,threshold) in zip((-1,1),(l,r)):
    indices=[keys.index(k) for k in ring]
    samples=[]
    for target in [None]+p['targets']:
        delta=None if target is None else accessor(g,target['POSITION'])
        need(delta is None or len(delta)==len(pos),'morph vertex count')
        coords=[tuple(pos[i][k]+(0 if delta is None else delta[i][k]) for k in range(3)) for i in indices]
        lens=[math.dist(v,coords[(k+1)%len(coords)]) for k,v in enumerate(coords)]
        need(all(math.isfinite(x) and x>1e-6 for x in lens),'noncollapsed cuff morph edges')
        samples.append({'minEdgeM':min(lens),'maxEdgeM':max(lens),'xSpanM':max(v[0] for v in coords)-min(v[0] for v in coords)})
    rep[str(s)]={'removedTriangleIds':sorted(l[0] if s<0 else r[0]),'ringSourceVertices':indices,'thresholdM':threshold,'samples':samples}
# Diagnostic index-only GLB: no coverage mask, no production ID, not compact.
j,b=g;new=copy.deepcopy(j)
a=j['accessors'][p['indices']]
fmt={5123:'H',5125:'I'}[a['componentType']]
idx=[v for i in retained for v in tris[i]]
buf=b+b'\0'*((-len(b))%4)
off=len(buf);chunk=struct.pack('<'+fmt*len(idx),*idx)
buf+=chunk
view=len(new['bufferViews'])
new['bufferViews'].append({'buffer':0,'byteOffset':off,'byteLength':len(chunk),'target':34963})
acc={'bufferView':view,'componentType':a['componentType'],'count':len(idx),'type':'SCALAR','min':[min(idx)],'max':[max(idx)]}
new['accessors'].append(acc)
new['meshes'][0]['primitives'][0]['indices']=len(new['accessors'])-1
new['buffers'][0]['byteLength']=len(buf)
draft=pack(new,buf)
gj,gb=unpack(draft)
need(gb[:len(b)]==b,'all original BIN bytes unchanged')
need(gj['accessors'][:-1]==j['accessors'] and gj['bufferViews'][:-1]==j['bufferViews'],'all source accessors unchanged')
need([x[0] for x in accessor((gj,gb),len(gj['accessors'])-1)]==idx,'exact retained index readback')
for k in j:
    if k not in ('buffers','bufferViews','accessors','meshes'):need(gj[k]==j[k],'exact inherited '+k)
rest=copy.deepcopy(gj['meshes']);rest[0]['primitives'][0]['indices']=p['indices']
need(rest==j['meshes'],'only index binding changed')
OUT.mkdir(parents=True,exist_ok=True)
report={'status':'TOPOLOGY_ONLY','sourceSHA256':digest(models[LONG]),'shortControlSHA256':digest(models[SHORT]),'fraction':f,'extentsM':extents,'originalTriangles':len(tris),'retainedTriangles':len(retained),'removedTriangles':len(removed),'retainedTriangleIds':retained,'cuts':rep,'morphSamplesPerCuff':27,'diagnosticGLB':{'bytes':len(draft),'sha256':digest(draft)},'coverage':'NOT_AUTHORED','art':'NOT_TESTED','runtimeAdmission':False}
(OUT/'cut-plan.json').write_text(json.dumps(report,indent=2,allow_nan=False))
(OUT/'diagnostic-mid-sleeve-NOT-RUNTIME.glb').write_bytes(draft)
print('W10_TOPOLOGY_ONLY',json.dumps({k:v for k,v in report.items() if k not in ('retainedTriangleIds','cuts')},separators=(',',':')))
