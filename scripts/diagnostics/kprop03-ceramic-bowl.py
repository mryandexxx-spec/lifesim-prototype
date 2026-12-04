"""KPROP03 exact catalog source, static authoring only."""
import bpy, hashlib, json, math, struct, io, urllib.request, urllib.parse
from pathlib import Path
from PIL import Image
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
assert bpy.app.version[:3]==(4,5,0)
OUT=Path('kprop03-result').resolve();OUT.mkdir(exist_ok=True)
URL='https://cdn.mint.gg/owned-artifacts/5bc028742b1220ed28c73fa138c7b413aa0d5f1c8b2658ef32871d1920408c55'
def sha(b):return hashlib.sha256(b).hexdigest()
with urllib.request.urlopen(urllib.request.Request(URL,headers={'User-Agent':'LifeSim CC0 asset authoring'}),timeout=60) as f:
    assert urllib.parse.urlparse(f.url).scheme=='https' and urllib.parse.urlparse(f.url).hostname=='cdn.mint.gg'
    src=f.read(4_000_001)
assert len(src)==1253180 and src[:4]==b'glTF'
def parse(raw):
    magic,ver,total,n,t=struct.unpack_from('<4sIIII',raw)
    assert magic==b'glTF' and ver==2 and total==len(raw) and t==0x4e4f534a
    j=json.loads(raw[20:20+n]);bn,bt=struct.unpack_from('<II',raw,20+n)
    assert bt==0x004e4942 and 28+n+bn==len(raw)
    return j,raw[28+n:]
def tris(j):
    return sum(j['accessors'][p['indices']]['count']//3 for m in j['meshes'] for p in m['primitives'])
j,d=parse(src);assert tris(j)==19436 and len(j['meshes'])==1 and len(j['materials'])==1
assert all('uri' not in im for im in j['images'])
report={'source':{'url':URL,'catalog':'https://mint.gg/free-3d-models/ceramic-mixing-bowl','license':'CC0','sha256':sha(src),'bytes':len(src),'triangles':tris(j)},'status':'AUTHORING_ONLY'}
source=OUT/'source.glb';source.write_bytes(src)
def reset():
    bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
def meshes():return [o for o in bpy.context.scene.objects if o.type=='MESH']
def points(os):return [o.matrix_world@v.co for o in os for v in o.data.vertices]
def bounds(ps):return [[min(p[k] for p in ps) for k in range(3)],[max(p[k] for p in ps) for k in range(3)]]
def select(os):
    bpy.ops.object.select_all(action='DESELECT')
    for o in os:o.select_set(True)
    bpy.context.view_layer.objects.active=os[0]
reset();bpy.ops.import_scene.gltf(filepath=str(source))
os=meshes();assert len(os)==1
o=os[0];o.data=o.data.copy();o.data.transform(o.matrix_world);o.parent=None;o.matrix_world=Matrix.Identity(4)
lo,hi=bounds(points([o]));dim=[hi[k]-lo[k] for k in range(3)]
report['sourceBoundsBlender']=[lo,hi]
assert dim[2]<min(dim[:2]) and max(dim[:2])/min(dim[:2])<1.1
for v in o.data.vertices:
    v.co.x=(v.co.x-(lo[0]+hi[0])/2)*.27/dim[0]
    v.co.y=(v.co.y-(lo[1]+hi[1])/2)*.27/dim[1]
    v.co.z=(v.co.z-lo[2])*.10/dim[2]
o.name='Ceramic mixing bowl';o.data.update();select([o])
o.data.calc_loop_triangles();initial=len(o.data.loop_triangles)
mod=o.modifiers.new('Mobile mesh reduction','DECIMATE');mod.ratio=min(1.,2700/initial)
bpy.ops.object.modifier_apply(modifier=mod.name)
o.data.calc_loop_triangles();report['reducedTriangles']=len(o.data.loop_triangles)
assert 500<=len(o.data.loop_triangles)<=3000
# Keep source material/UV; do not replace the real texture with a flat material.
glb=OUT/'prep-bowl-A1.glb'
bpy.ops.export_scene.gltf(filepath=str(glb),export_format='GLB',use_selection=True,export_image_format='AUTO',export_texcoords=True,export_normals=True)
doc,data=parse(glb.read_bytes());assert len(doc['meshes'])==1 and len(doc['materials'])==1
m=doc['materials'][0];pbr=m.get('pbrMetallicRoughness',{})
roles={}
def role(info,name):
    if info:
        idx=doc['textures'][info['index']]['source'];roles.setdefault(idx,set()).add(name)
role(pbr.get('baseColorTexture'),'color');role(pbr.get('metallicRoughnessTexture'),'arm');role(m.get('normalTexture'),'normal');role(m.get('occlusionTexture'),'arm');role(m.get('emissiveTexture'),'color')
assert len(roles)==len(doc['images']),roles
views={im['bufferView']:(i,im) for i,im in enumerate(doc['images'])}
assert len(views)==len(doc['images']) and not set(views)&{a['bufferView'] for a in doc['accessors']}
out=bytearray();report['maps']=[]
for i,v in enumerate(doc['bufferViews']):
    start=v.get('byteOffset',0);old=data[start:start+v['byteLength']]
    assert len(old)==v['byteLength'];payload=old
    if i in views:
        idx,im=views[i];rs=roles[idx];cap=512 if 'color'in rs or 'normal'in rs else 256
        with Image.open(io.BytesIO(old)) as pic:
            w,h=pic.size;factor=min(1.,cap/max(w,h));size=(max(1,round(w*factor)),max(1,round(h*factor)))
            pic=pic.resize(size,Image.Resampling.LANCZOS)
            dest=io.BytesIO()
            # Preserve alpha if nonopaque; otherwise use bounded high-quality JPEG.
            alpha=pic.getchannel('A') if 'A' in pic.getbands() else None
            if alpha is not None and alpha.getextrema()[0]<255:
                pic.save(dest,format='PNG',optimize=True);im['mimeType']='image/png'
            else:
                pic.convert('RGB').save(dest,format='JPEG',quality=90 if 'normal'in rs else 88,subsampling=0,optimize=True);im['mimeType']='image/jpeg'
            payload=dest.getvalue()
        with Image.open(io.BytesIO(payload)) as check:assert check.size==size
        report['maps'].append({'roles':sorted(rs),'sourceSize':[w,h],'size':list(size),'bytes':len(payload)})
    out.extend(b'\0'*(-len(out)%4));v['byteOffset']=len(out);v['byteLength']=len(payload);out.extend(payload)
    if i not in views:assert bytes(out[v['byteOffset']:])==old
out.extend(b'\0'*(-len(out)%4));doc['buffers'][0]['byteLength']=len(out)
js=json.dumps(doc,separators=(',',':'),ensure_ascii=True).encode();js+=b' '*(-len(js)%4)
raw=struct.pack('<4sIIII',b'glTF',2,28+len(js)+len(out),len(js),0x4e4f534a)+js+struct.pack('<II',len(out),0x004e4942)+out
glb.write_bytes(raw);report.update(bytes=len(raw),sha256=sha(raw),triangles=tris(doc),materials=len(doc['materials']))
reset();bpy.ops.import_scene.gltf(filepath=str(glb));board=meshes();assert len(board)==1
def make_bvh(os):
    vs=[];ts=[]
    for o in os:
        start=len(vs);vs.extend(o.matrix_world@v.co for v in o.data.vertices);o.data.calc_loop_triangles()
        ts.extend(tuple(start+i for i in t.vertices) for t in o.data.loop_triangles)
    return BVHTree.FromPolygons(vs,ts,all_triangles=True)
bb=bounds(points(board));report['boundsBlender']=bb
bvh=make_bvh(board)
def hit(b,x,z,up=False):
    p,n,i,d=b.ray_cast(Vector((x,-z,-2 if up else 2)),Vector((0,0,1 if up else -1)),4)
    return None if p is None else float(p.z)
workpath=Path('assets/furniture/meshy-room-v2/prep.oak.b1-81b9e607.glb')
assert sha(workpath.read_bytes())=='81b9e607115463899cc1e0cf3f24de98e476aec767a66a732e909f7e1ef2b0ac'
bpy.ops.import_scene.gltf(filepath=str(workpath.resolve()));work=[o for o in meshes() if o not in board];assert work
wbvh=make_bvh(work)
for o in work:bpy.data.objects.remove(o,do_unlink=True)
bpy.context.view_layer.update()
samples=[];qs=[[],[],[],[]]
for ix in range(55):
    for iz in range(55):
        x=-.135+.005*ix;z=-.135+.005*iz
        by=hit(bvh,x,z,True)
        if by is None:continue
        wy=hit(wbvh,.26+x,-.21+z)
        assert wy is not None,('overhang',x,z)
        val=wy-by;samples.append(val);qs[(x>=0)+2*(z>=0)].append(val)
assert samples and all(qs)
bottom=max(samples);support=[min(bottom-v for v in q) for q in qs]
# Measure central cavity floor, underside thickness, and rim at eight radial directions.
floor=[hit(bvh,x,z) for x,z in [(0,0),(.03,0),(-.03,0),(0,.03),(0,-.03)]]
under=[hit(bvh,x,z,True) for x,z in [(0,0),(.03,0),(-.03,0),(0,.03),(0,-.03)]]
rim=[]
for i in range(8):
    a=2*math.pi*i/8;h=[hit(bvh,t*math.cos(a),t*math.sin(a)) for t in [.105,.11,.115,.12,.125,.13]]
    rim.append(max(v for v in h if v is not None))
depth=min(rim)-max(floor);thickness=min(a-b for a,b in zip(floor,under))
report['contact']={'center':[.26,bottom,-.21],'samples':len(samples),'quadrantMinGaps':support,'maxGap':bottom-min(samples),'floor':floor,'rim':rim,'cavityDepth':depth,'minFloorThickness':thickness,'boardAabbGap':.26+bb[0][0]-.04}
# Ensure dimensions, hollow cavity, support and budget, not just a successful export.
checks={'budget':len(raw)<=300*1024 and tris(doc)<=3000,'bounds':abs(bb[0][2])<=.002 and .095<=bb[1][2]<=.105 and max(abs(bb[0][0]),abs(bb[1][0]),abs(bb[0][1]),abs(bb[1][1]))<=.136,'support':max(support)<=.002,'cavity':depth>=.035 and thickness>=.001,'boardSeparation':report['contact']['boardAabbGap']>=.08}
report['checks']=checks;report['status']='GEOMETRY_CANDIDATE_PASS' if all(checks.values()) else 'GEOMETRY_HOLD'
sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.samples=16;sc.cycles.use_denoising=True
sc.render.resolution_x=560;sc.render.resolution_y=420;sc.render.resolution_percentage=100
sc.world.use_nodes=True;sc.world.node_tree.nodes['Background'].inputs[0].default_value=(.62,.66,.72,1);sc.world.node_tree.nodes['Background'].inputs[1].default_value=.5
sc.view_settings.view_transform='AgX';sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGBA';sc.render.film_transparent=True
for pos,power,size in [((.6,-.4,.8),45,.7),((-.5,.3,.5),25,.6),((0,.7,.5),35,.5)]:
    bpy.ops.object.light_add(type='AREA',location=pos);l=bpy.context.object;l.data.energy=power;l.data.size=size;l.rotation_euler=(-l.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add();cam=bpy.context.object;cam.data.type='ORTHO';cam.data.ortho_scale=.38;sc.camera=cam
for label,pos in [('three-quarter',(.55,-.7,.65)),('top',(.0,.01,1.1))]:
    cam.location=pos;cam.rotation_euler=(Vector((0,0,.045))-cam.location).to_track_quat('-Z','Y').to_euler();sc.render.filepath=str(OUT/(label+'.png'));bpy.ops.render.render(write_still=True)
report['renders']={p.name:{'sha256':sha(p.read_bytes()),'bytes':p.stat().st_size} for p in OUT.glob('*.png')}
report['limitations']='Static bowl candidate only; live four-rig clearance and owner art disposition still required.'
(OUT/'report.json').write_text(json.dumps(report,indent=2));print('KPROP03_AUTHORING '+json.dumps(report),flush=True)
