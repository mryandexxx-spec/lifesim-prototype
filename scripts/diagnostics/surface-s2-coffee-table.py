"""S2 isolated geometry and actual visual evidence, no production changes."""
from pathlib import Path
import math,struct,hashlib,json
P=Path
OUT=P('surface-s2-result');OUT.mkdir(exist_ok=True)
src=P('assets/furniture/meshy-room-v2/coffee_table.glb')
raw=src.read_bytes()
sha=lambda b:hashlib.sha256(b).hexdigest()
assert len(raw)==411124 and sha(raw)=='2dee720c2c7ccdc57b3d4e3c44cab30e7fae446543f005169817ccaefe1233fa'
magic,version,total,n,jtype=struct.unpack_from('<4sIIII',raw)
assert (magic,version,total,jtype)==(b'glTF',2,len(raw),0x4e4f534a)
j=json.loads(raw[20:20+n]);bn,bt=struct.unpack_from('<II',raw,20+n);assert bt==0x004e4942
buf=raw[28+n:28+n+bn]
assert j['nodes']==[{'name':'geometry_0','mesh':0}] and len(j['meshes'])==len(j['materials'])==1
prim=j['meshes'][0]['primitives'][0];assert prim['attributes']=={'POSITION':1,'TEXCOORD_0':2,'NORMAL':3} and prim['indices']==0
assert len(j['bufferViews'])==5 and len(j['accessors'])==4 and j['images'][0]['bufferView']==2
def stream(k):
 a=j['accessors'][k];v=j['bufferViews'][a['bufferView']]
 assert not v.get('byteStride') and not a.get('sparse')
 return buf[v.get('byteOffset',0)+a.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']]
pos=list(struct.iter_unpack('<3f',stream(1)));nor=list(struct.iter_unpack('<3f',stream(3)));uv=list(struct.iter_unpack('<2f',stream(2)))
ids=[v[0] for v in struct.iter_unpack('<I',stream(0))];triangles=list(zip(ids[::3],ids[1::3],ids[2::3]))
assert len(pos)==len(nor)==len(uv)==4007 and len(triangles)==3627
lo=j['accessors'][1]['min'];hi=j['accessors'][1]['max']
sx=1.395/(hi[0]-lo[0]);sy=.78/(hi[1]-lo[1]);sz=.7254/(hi[2]-lo[2])
fitted=[((x-(lo[0]+hi[0])/2)*sx,(y-lo[1])*sy,(z-(lo[2]+hi[2])/2)*sz) for x,y,z in pos]
parent=list(range(len(pos)))
def root(i):
 while parent[i]!=i:parent[i]=parent[parent[i]];i=parent[i]
 return i
def union(a,b):parent[root(b)]=root(a)
seen={}
for i,v in enumerate(pos):
 key=tuple(math.floor(x*1e5+.5) for x in v)
 if key in seen:union(i,seen[key])
 else:seen[key]=i
for a,b,c in triangles:union(a,b);union(a,c)
groups={}
for tri in triangles:groups.setdefault(root(tri[0]),[]).append(tri)
assert len(groups)==17
def bounds(points):return [[min(p[k] for p in points) for k in range(3)],[max(p[k] for p in points) for k in range(3)]]
rec={k:{'triangles':len(g),'bounds':bounds([fitted[i] for t in g for i in t])} for k,g in groups.items()}
removed={k for k,g in rec.items() if g['bounds'][0][1]>=.40 and g['bounds'][1][1]>.45}
assert sorted(rec[k]['triangles'] for k in removed)==[173,186,207,316,342,680,700]
keep=[t for t in triangles if root(t[0]) not in removed]
assert len(keep)==1023 and len(groups)-len(removed)==10
top_groups=[k for k in groups if k not in removed and rec[k]['triangles']==110 and rec[k]['bounds'][0][1]>.40]
assert len(top_groups)==1
top=rec[top_groups[0]]['bounds'][1][1];assert .446<top<.447
lift=.46/top
image_view=j['bufferViews'][2]
image=buf[image_view['byteOffset']:image_view['byteOffset']+image_view['byteLength']]
def build(tris,scale_y,clean_top=False):
 used=sorted({i for t in tris for i in t});remap={v:i for i,v in enumerate(used)}
 vv=[(fitted[i][0],fitted[i][1]*scale_y,fitted[i][2]) for i in used]
 nn=[]
 for i in used:
  x,y,z=nor[i];v=(x/sx,y/(sy*scale_y),z/sz);l=math.sqrt(sum(t*t for t in v));nn.append(tuple(t/l for t in v))
 ii=[tuple(remap[i] for i in t) for t in tris]
 uvs=[uv[i] for i in used]
 if clean_top:
  # Source atlas unchanged. Remap only the upward-facing tabletop triangles
  # to the verified clean wood patch (1024x1024 atlas; inner 72x34 pixels).
  # Duplicate shared corners so side, shelf and leg UVs remain identical.
  original=[[(vv[i],nn[i],uvs[i]) for i in t] for t in ii]
  selected=[]
  for k,t in enumerate(ii):
   a,b,c=[vv[i] for i in t]
   u=[b[i]-a[i] for i in range(3)];v=[c[i]-a[i] for i in range(3)]
   cross=(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])
   length=math.sqrt(sum(q*q for q in cross))
   if min(a[1],b[1],c[1])>.445 and length>0 and cross[1]/length>.5:selected.append(k)
  assert len(selected)==29
  chosen=set(selected);topids={i for k in chosen for i in ii[k]};rest={i for k,t in enumerate(ii) if k not in chosen for i in t}
  assert len(topids)==64 and len(topids&rest)==19
  replacement={}
  for i in sorted(topids):
   x,_,z=vv[i];u=(220+(x+.6975)/1.395*72)/1024;v=(929+(z+.3627)/.7254*34)/1024
   assert 220/1024-1e-8<=u<=292/1024+1e-8 and 929/1024-1e-8<=v<=963/1024+1e-8
   if i in rest:
    replacement[i]=len(vv);vv.append(vv[i]);nn.append(nn[i]);uvs.append((u,v))
   else:replacement[i]=i;uvs[i]=(u,v)
  ii=[tuple(replacement[i] for i in t) if k in chosen else t for k,t in enumerate(ii)]
  for k,t in enumerate(ii):
   for c,i in enumerate(t):
    assert (vv[i],nn[i])==original[k][c][:2]
    if k not in chosen:assert uvs[i]==original[k][c][2]
  assert len(vv)==1406
 stream_values=[b''.join(struct.pack('<3I',*t) for t in ii),b''.join(struct.pack('<3f',*p) for p in vv),image,b''.join(struct.pack('<2f',*p) for p in uvs),b''.join(struct.pack('<3f',*v) for v in nn)]
 doc=json.loads(json.dumps(j));out=bytearray()
 for view,data in zip(doc['bufferViews'],stream_values):
  while len(out)%4:out.append(0)
  view['byteOffset']=len(out);view['byteLength']=len(data);out.extend(data)
 while len(out)%4:out.append(0)
 for k,fmt,data in [(1,'<3f',stream_values[1]),(2,'<2f',stream_values[3]),(3,'<3f',stream_values[4])]:
  values=list(struct.iter_unpack(fmt,data));ac=doc['accessors'][k]
  ac.update(count=len(vv),byteOffset=0,min=[min(v[i] for v in values) for i in range(len(values[0]))],max=[max(v[i] for v in values) for i in range(len(values[0]))])
 doc['accessors'][0].update(count=3*len(ii),min=[0],max=[len(vv)-1])
 doc['buffers'][0]['byteLength']=len(out)
 js=json.dumps(doc,separators=(',',':'),ensure_ascii=True).encode();js+=b' '*(-len(js)%4)
 return struct.pack('<4sIIII',b'glTF',2,28+len(js)+len(out),len(js),0x4e4f534a)+js+struct.pack('<II',len(out),0x004e4942)+out,list(struct.iter_unpack('<3f',stream_values[1])),ii
before,_,_=build(triangles,1.)
a1,_,_=build(keep,lift)
assert sha(a1)=='159315f018abd5c9dd5dfee5c2c17e381bc49bf4e4a284f44d910219af37834e'
after,actual,idx=build(keep,lift,clean_top=True)
(OUT/'coffee-table-before.glb').write_bytes(before);(OUT/'coffee-table-A2.glb').write_bytes(after)
bb=bounds(actual);assert abs(bb[0][1])<1e-6 and abs(bb[1][1]-.46)<1e-6
assert bb[0][0]>=-.75 and bb[1][0]<=.75 and bb[0][2]>=-.39 and bb[1][2]<=.39
projected=[]
for ia,ib,ic in idx:
 a,b,c=actual[ia],actual[ib],actual[ic];ux,uz=b[0]-a[0],b[2]-a[2];vx,vz=c[0]-a[0],c[2]-a[2];d=ux*vz-uz*vx
 if abs(d)>1e-10:projected.append((a,ux,uz,vx,vz,d,b[1]-a[1],c[1]-a[1],min(a[0],b[0],c[0]),max(a[0],b[0],c[0]),min(a[2],b[2],c[2]),max(a[2],b[2],c[2])))
def ray(x,z):
 hit=-math.inf
 for a,ux,uz,vx,vz,d,uy,vy,x0,x1,z0,z1 in projected:
  if not (x0-1e-7<=x<=x1+1e-7 and z0-1e-7<=z<=z1+1e-7):continue
  u=((x-a[0])*vz-(z-a[2])*vx)/d;v=(ux*(z-a[2])-uz*(x-a[0]))/d
  if u>=-1e-7 and v>=-1e-7 and u+v<=1+1e-7:hit=max(hit,a[1]+u*uy+v*vy)
 return hit
ys=[ray(-.65+ix*.01,-.32+iz*.01) for ix in range(131) for iz in range(65)]
assert len(ys)==8515
# R5b actual props' support base points, not a change to the effect or motion.
role_points=[(0,0,.4695),(-.35,.09,.461),(.35,.09,.461),(0,-.19,.462)]
role_gaps=[y-ray(x,z) for x,z,y in role_points]
checks={'budget':len(after)<=450*1024 and len(idx)<=1500,'support':all(math.isfinite(y) and 0<=.46-y+1e-7<=.0030001 for y in ys),'clearAbove':all(p[1]<=.460001 for p in actual),'roleGaps':all(0<=g<=.012 for g in role_gaps)}
report={'source':str(src),'sourceSHA256':sha(raw),'candidateSHA256':sha(after),'bytes':len(after),'vertices':len(actual),'triangles':len(idx),'materials':1,'bounds':bb,'groupsBefore':17,'groupsAfter':10,'removed':[rec[k] for k in sorted(removed)],'originalTop':top,'verticalScale':lift,'textureSHA256':sha(image),'supportRegion':[-.65,.65,-.32,.32],'supportPlane':.46,'supportSamples':len(ys),'minY':min(ys),'maxY':max(ys),'maxGap':.46-min(ys),'roleGaps':role_gaps,'checks':checks,'status':'GEOMETRY_CANDIDATE_PASS' if all(checks.values()) else 'GEOMETRY_HOLD'}
(OUT/'report.json').write_text(json.dumps(report,indent=2));print('SURFACE_S2_GEOMETRY '+json.dumps(report),flush=True)
# Real exact model renders, same fixed camera and lighting, no invented illustration.
import bpy
from mathutils import Vector
def material(name,color,rough=.8):
 m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True;m.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(*color,1);m.node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value=rough;return m
def render(file,label):
 bpy.ops.wm.read_factory_settings(use_empty=True)
 sc=bpy.context.scene
 bpy.ops.import_scene.gltf(filepath=str(file.resolve()))
 bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.003))
 bpy.context.object.data.materials.append(material('studio floor',(.32,.33,.31)))
 bpy.ops.object.camera_add(location=(1.9,-2.5,1.9))
 cam=bpy.context.object;cam.rotation_euler=(Vector((0,0,.32))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.type='ORTHO';cam.data.ortho_scale=2.15;sc.camera=cam
 for name,location,power,size in [('key',(0,-2.5,4),450,4),('fill',(-3,1,2.4),180,3),('rim',(2,3,3),350,3)]:
  data=bpy.data.lights.new(name,'AREA');data.energy=power;data.shape='DISK';data.size=size;ob=bpy.data.objects.new(name,data);sc.collection.objects.link(ob);ob.location=location;ob.rotation_euler=(Vector((0,0,.3))-ob.location).to_track_quat('-Z','Y').to_euler()
 sc.world=bpy.data.worlds.new('studio world');sc.world.use_nodes=True;sc.world.node_tree.nodes.get('Background').inputs[0].default_value=(.24,.24,.24,1);sc.world.node_tree.nodes.get('Background').inputs[1].default_value=.55
 sc.render.engine='CYCLES';sc.cycles.samples=24;sc.cycles.use_denoising=True
 sc.render.resolution_x=800;sc.render.resolution_y=650;sc.render.resolution_percentage=100
 sc.render.image_settings.file_format='PNG';dest=OUT/(label+'.png');sc.render.filepath=str(dest.resolve());bpy.ops.render.render(write_still=True)
 return {'sha256':sha(dest.read_bytes()),'bytes':dest.stat().st_size}
report['uvCorrection']={'selectedTriangles':29,'duplicateVertices':19,'atlasPixels':[220,929,292,963],'exactCornerPositionsNormals':True,'nonTopUVsUnchanged':True}
report['renders']={'before':render(OUT/'coffee-table-before.glb','before'),'after':render(OUT/'coffee-table-A2.glb','after')}
(OUT/'report.json').write_text(json.dumps(report,indent=2));print('SURFACE_S2_AUTHORING '+json.dumps(report),flush=True)
