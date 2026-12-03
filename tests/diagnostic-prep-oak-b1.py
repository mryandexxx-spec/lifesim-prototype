"""B1.3 diagnostic only. Adapt verified existing GLB; no release/runtime modifications."""
from pathlib import Path
import hashlib,struct,json,math
P=Path
site=P('game/site')
evidence=P('evidence');evidence.mkdir(exist_ok=True)
asset=site/'assets/furniture/meshy-room-v2/microwave_counter.glb'
original=asset.read_bytes()
sha='dbf205e91812874d8dc560f9039bfcb4aeb401dcd1358e0239c623d97e8290a7'
assert len(original)==432064 and hashlib.sha256(original).hexdigest()==sha
magic,version,total,n,jtype=struct.unpack_from('<4sIIII',original)
assert (magic,version,total,jtype)==(b'glTF',2,len(original),0x4e4f534a)
j=json.loads(original[20:20+n])
bn,bt=struct.unpack_from('<II',original,20+n);assert bt==0x004e4942
buf=original[28+n:28+n+bn]
assert j['nodes']==[{'name':'geometry_0','mesh':0}]
assert len(j['meshes'])==1 and len(j['meshes'][0]['primitives'])==1 and len(j['materials'])==1
prim=j['meshes'][0]['primitives'][0]
assert prim['attributes']=={'POSITION':1,'TEXCOORD_0':2,'NORMAL':3} and prim['indices']==0
assert len(j['bufferViews'])==5 and len(j['accessors'])==4 and j['images'][0]['bufferView']==2
def stream(k):
 a=j['accessors'][k];v=j['bufferViews'][a['bufferView']]
 assert not v.get('byteStride') and not a.get('sparse')
 return buf[v.get('byteOffset',0)+a.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']]
pos=list(struct.iter_unpack('<3f',stream(1)))
nor=list(struct.iter_unpack('<3f',stream(3)))
uv=list(struct.iter_unpack('<2f',stream(2)))
ids=[v[0] for v in struct.iter_unpack('<I',stream(0))]
assert len(pos)==len(nor)==len(uv)==4345 and len(ids)==10878
lo=j['accessors'][1]['min'];hi=j['accessors'][1]['max']
sx=1.209/(hi[0]-lo[0]);sy=1.23/(hi[1]-lo[1]);sz=.7998/(hi[2]-lo[2])
fitted=[(-(x-(lo[0]+hi[0])/2)*sx,(y-lo[1])*sy,-(z-(lo[2]+hi[2])/2)*sz) for x,y,z in pos]
parent=list(range(len(pos)))
def root(i):
 while parent[i]!=i:parent[i]=parent[parent[i]];i=parent[i]
 return i
def union(a,b):parent[root(a)]=root(b)
seen={}
for i,v in enumerate(pos):
 key=tuple(math.floor(x*1e5+.5) for x in v)
 if key in seen:union(i,seen[key])
 else:seen[key]=i
triangles=list(zip(ids[::3],ids[1::3],ids[2::3]))
for a,b,c in triangles:union(a,b);union(a,c)
groups={}
for tri in triangles:groups.setdefault(root(tri[0]),[]).append(tri)
assert len(groups)==106,len(groups)
removed={k for k,g in groups.items() if min(fitted[i][1] for t in g for i in t)>=.84}
keep=[t for t in triangles if root(t[0]) not in removed]
assert len(removed)==69 and len(keep)==1046,(len(removed),len(keep))
used=sorted({i for t in keep for i in t});remap={v:i for i,v in enumerate(used)}
max_y=max(fitted[i][1] for i in used)
assert abs(max_y-.857215293198824)<1e-6,max_y
assert abs(min(fitted[i][1] for i in used))<1e-6
lift=.945/max_y
def normal(i):
 x,y,z=nor[i];v=(-x/sx,y/(sy*lift),-z/sz);l=math.sqrt(sum(t*t for t in v));assert l>0
 return tuple(t/l for t in v)
positions=[(fitted[i][0],fitted[i][1]*lift,fitted[i][2]) for i in used]
normals=[normal(i) for i in used]
uvs=[uv[i] for i in used]
tri=[tuple(remap[i] for i in t) for t in keep]
# Rebuild glTF without discarded vertices. Retain the exact source image bytes.
index=b''.join(struct.pack('<3I',*t) for t in tri)
pos_stream=b''.join(struct.pack('<3f',*p) for p in positions)
normal_stream=b''.join(struct.pack('<3f',*v) for v in normals)
uv_stream=b''.join(struct.pack('<2f',*v) for v in uvs)
image_view=j['bufferViews'][2]
image=buf[image_view['byteOffset']:image_view['byteOffset']+image_view['byteLength']]
streams=[index,pos_stream,image,uv_stream,normal_stream]
out=bytearray()
for view,data in zip(j['bufferViews'],streams):
 while len(out)%4:out.append(0)
 view['byteOffset']=len(out);view['byteLength']=len(data);out.extend(data)
while len(out)%4:out.append(0)
actual=list(struct.iter_unpack('<3f',pos_stream))
bounds={'min':[min(p[k] for p in actual) for k in range(3)],'max':[max(p[k] for p in actual) for k in range(3)]}
assert abs(bounds['min'][1])<1e-6 and abs(bounds['max'][1]-.945)<1e-6
assert bounds['min'][0]>=-.65 and bounds['max'][0]<=.65 and bounds['min'][2]>=-.43 and bounds['max'][2]<=.43
for k,fmt,data in [(1,'<3f',pos_stream),(2,'<2f',uv_stream),(3,'<3f',normal_stream)]:
 values=list(struct.iter_unpack(fmt,data));ac=j['accessors'][k]
 ac['count']=len(used);ac['byteOffset']=0
 ac['min']=[min(v[i] for v in values) for i in range(len(values[0]))]
 ac['max']=[max(v[i] for v in values) for i in range(len(values[0]))]
j['accessors'][0].update(count=3*len(tri),min=[0],max=[len(used)-1])
j['buffers'][0]['byteLength']=len(out)
# Ray grid measures actual re-serialized float32 triangles, not a bounding box.
def top(x,z):
 hit=-math.inf
 for ia,ib,ic in tri:
  a,b,c=actual[ia],actual[ib],actual[ic]
  ux,uz=b[0]-a[0],b[2]-a[2];vx,vz=c[0]-a[0],c[2]-a[2]
  d=ux*vz-uz*vx
  if abs(d)<1e-10:continue
  u=((x-a[0])*vz-(z-a[2])*vx)/d
  v=(ux*(z-a[2])-uz*(x-a[0]))/d
  if u>=-1e-7 and v>=-1e-7 and u+v<=1+1e-7:hit=max(hit,a[1]+u*(b[1]-a[1])+v*(c[1]-a[1]))
 return hit
ys=[top(-.5+i*.02,-.34+k*.02) for i in range(51) for k in range(35)]
assert len(ys)==1785 and all(math.isfinite(y) and abs(y-.945)<=.005 for y in ys),(min(ys),max(ys))
js=json.dumps(j,separators=(',',':'),ensure_ascii=True).encode();js+=b' '*(-len(js)%4)
data=struct.pack('<4sIIII',b'glTF',2,28+len(js)+len(out),len(js),0x4e4f534a)+js+struct.pack('<II',len(out),0x004e4942)+out
assert len(data)<650000
digest=hashlib.sha256(data).hexdigest()
(evidence/'prep-oak-b1-candidate.glb').write_bytes(data)
receipt={'sourceSha256':sha,'candidateSha256':digest,'bytes':len(data),'triangles':len(tri),'vertices':len(used),'bounds':bounds,'sourceTextureSha256':hashlib.sha256(image).hexdigest(),'removedComponents':len(removed),'retainedComponents':len(groups)-len(removed),'supportRays':len(ys),'supportMin':min(ys),'supportMax':max(ys)}
(evidence/'prep-oak-candidate.json').write_text(json.dumps(receipt,indent=2))
print('PREP_OAK_CANDIDATE',json.dumps(receipt),flush=True)
# Disposable QA site only. Same exact SKU and canonical placement, native-space fit.
asset.write_bytes(data)
meta=site/'src/meshy-room-v2-data.js';s=meta.read_text()
start=s.index('Object.freeze([')+len('Object.freeze(')
entries,end=json.JSONDecoder().raw_decode(s[start:])
entry=next(x for x in entries if x['sku']=='prep.oak')
assert entry['slug']=='microwave_counter' and entry['sha256']==sha
entry.update(height=bounds['max'][1],rotationY=0,bounds=bounds,bytes=len(data),sha256=digest,authoredSpace='instance-local')
meta.write_text(s[:start]+json.dumps(entries,separators=(',',':'),ensure_ascii=False)+s[start+end:])
# Use the known real saved native preparation stage; no other SKU test replay.
test=P('game/tests/a5-world-browser.py')
t=test.read_text()
def replace_once(a,b):
 global t
 assert t.count(a)==1,(a,t.count(a));t=t.replace(a,b,1)
replace_once("for kind in ['fridge','prep','cook','wash','meal','grill']:","for kind in ['prep']:")
probe="""async ({id,expected})=>{
 const pc=await import('playcanvas'),app=pc.Application.getApplication();
 const root=app.root.findByName('F2 purchased / '+id);
 const node=root?.findByName('Meshy furniture prep.oak');
 if(!node?.enabled)throw Error('candidate is not ready');
 const meshes=node.findComponents('render').filter(c=>c.enabled&&c.entity.enabled).flatMap(c=>c.meshInstances).filter(m=>m.visible!==false);
 if(meshes.length!==1)throw Error('expected single visible candidate');
 const p=[];if(meshes[0].mesh.getPositions(p)!==expected)throw Error('wrong candidate vertex count');
 let top=-Infinity;for(let i=1;i<p.length;i+=3)top=Math.max(top,p[i]);
 if(Math.abs(top-.945)>1e-5)throw Error('wrong candidate worktop');
 const vec=v=>[v.x,v.y,v.z];
 const props=['F4G chopped ingredients','F4G prep bowl'].map(name=>{const e=root.findByName(name);return {name,enabled:e?.enabled,position:e?vec(e.getLocalPosition()):null,scale:e?vec(e.getLocalScale()):null};});
 return {vertices:p.length/3,top,props,visual:window.__LifeSimFurnitureVisualQA()[id]};
}"""
anchor="     await page.screenshot(path=str(out/('world-motion-kitchen-'+kind+'.png')))"
replace_once(anchor,anchor+"\n     live=await page.evaluate("+repr(probe)+",{'id':furniture_id,'expected':"+str(len(used))+"})\n     assert live['visual']['sku']=='prep.oak' and not live['visual']['fallbackEnabled'],live\n     (out/'prep-oak-live.json').write_text(json.dumps({'live':live,'actor':first,'candidateSha256':"+repr(digest)+"},indent=2))\n     print('PREP_OAK_LIVE',json.dumps(live),flush=True)")
test.write_text(t)
print('PREP_OAK_DIAGNOSTIC_READY',flush=True)
