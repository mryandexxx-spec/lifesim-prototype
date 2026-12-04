"""Stage the exact B1.3 authored instance-local worktop from the retained original asset."""
from pathlib import Path
import hashlib,struct,json,math,base64
P=Path
site=P(__file__).resolve().parents[1]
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
assert digest=='96d90674411a46f9a386684ff29abd9cb1b8e98754e7b5e9680196bc76544589' and len(data)==303324, (digest,len(data))
# ART1: original atlas has black/missing paint on the large rear panel.
# Remap only the isolated rear triangles to a measured painted-green region
# of the same original atlas; all index, position, normal, texture bytes stay.
back=(206,382,528,804,946,947,948,949,996,997,998,999)
verts=sorted({i for k in back for i in tri[k]})
assert len(verts)==30 and not set(verts)&{i for k,t in enumerate(tri) if k not in back for i in t}
lo=[min(actual[i][k] for i in verts) for k in (0,1)]
hi=[max(actual[i][k] for i in verts) for k in (0,1)]
off=j['bufferViews'][3]['byteOffset']
before=bytes(out)
for i in verts:
 x,y,z=actual[i]
 u=(140+24*(x-lo[0])/(hi[0]-lo[0]))/1024
 v=(980-24*(y-lo[1])/(hi[1]-lo[1]))/1024
 struct.pack_into('<2f',out,off+8*i,u,v)
assert out[:off]==before[:off] and out[off+len(uv_stream):]==before[off+len(uv_stream):]
assert all(out[off+8*i:off+8*i+8]==before[off+8*i:off+8*i+8] for i in range(len(used)) if i not in verts)
uv=list(struct.iter_unpack('<2f',out[off:off+len(uv_stream)]))
j['accessors'][2]['min']=[min(q[k] for q in uv) for k in range(2)]
j['accessors'][2]['max']=[max(q[k] for q in uv) for k in range(2)]
js=json.dumps(j,separators=(',',':'),ensure_ascii=True).encode();js+=b' '*(-len(js)%4)
data=struct.pack('<4sIIII',b'glTF',2,28+len(js)+len(out),len(js),0x4e4f534a)+js+struct.pack('<II',len(out),0x004e4942)+out
digest=hashlib.sha256(data).hexdigest()
assert digest=='81b9e607115463899cc1e0cf3f24de98e476aec767a66a732e909f7e1ef2b0ac' and len(data)==303324,(digest,len(data))
dest=site/'assets/furniture/meshy-room-v2/prep.oak.b1-81b9e607.glb'
if dest.is_symlink() or (dest.exists() and dest.read_bytes()!=data):raise RuntimeError('Conflicting prep oak payload')
if not dest.exists():dest.write_bytes(data)
print('PREP_OAK_B1_STAGE PASS',digest,len(data),len(ys),flush=True)

# Store the exact reviewed WebKit render, not a second nondeterministic render.
thumb=base64.b64decode(''.join((asset.parent/'prep.oak.b1-81b9e607.thumbnail.b64').read_text().split()),validate=True)
assert len(thumb)==83057 and hashlib.sha256(thumb).hexdigest()=='c71c41e0ee6bc4bddb4d64429b8bf90b4fd432455da05750789b803c21289261'
assert thumb[:8]==b'\x89PNG\r\n\x1a\n' and struct.unpack_from('>2I',thumb,16)==(384,384)
thumb_dest=asset.parent/'thumbnails/prep.oak.b1-81b9e607.png'
if thumb_dest.is_symlink() or (thumb_dest.exists() and thumb_dest.read_bytes()!=thumb):raise RuntimeError('Conflicting prep oak thumbnail')
thumb_dest.parent.mkdir(parents=True,exist_ok=True)
if not thumb_dest.exists():thumb_dest.write_bytes(thumb)
print('PREP_OAK_B1_THUMB PASS',hashlib.sha256(thumb).hexdigest(),len(thumb),flush=True)
