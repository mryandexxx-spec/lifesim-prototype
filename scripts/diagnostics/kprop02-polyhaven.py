"""KPROP-02 isolated authoring: exact CC0 Poly Haven board, no game writes."""
import bpy, hashlib, json, math, pathlib, struct, tempfile, urllib.request, urllib.parse
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from pathlib import Path
assert bpy.app.version[:3]==(4,5,0)
OUT=Path('kprop02-result').resolve()
OUT.mkdir(exist_ok=True)
SRC=Path(tempfile.mkdtemp(prefix='kprop02-source-'))
NAME='wooden_cutting_board'
UA='LifeSim asset authoring / Poly Haven CC0 (mryandexxx-spec/lifesim-prototype)'
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def get(url,limit):
    assert urllib.parse.urlparse(url).scheme=='https'
    assert urllib.parse.urlparse(url).hostname in ('api.polyhaven.com','dl.polyhaven.org','cdn.polyhaven.com')
    req=urllib.request.Request(url,headers={'User-Agent':UA})
    with urllib.request.urlopen(req,timeout=60) as f:
        assert urllib.parse.urlparse(f.url).hostname in ('api.polyhaven.com','dl.polyhaven.org','cdn.polyhaven.com'),f.url
        data=f.read(limit+1)
    assert len(data)<=limit
    return data
metadata=get('https://api.polyhaven.com/files/'+NAME,1_000_000)
(OUT/'source-api.json').write_bytes(metadata)
meta=json.loads(metadata);entry=meta['gltf']['1k']['gltf']
report={'source':{'asset':NAME,'author':'Kuutti Siitonen','license':'CC0','url':'https://polyhaven.com/a/'+NAME,'files':[]},'status':'AUTHORING_ONLY'}
def save(url,p,info=None):
    data=get(url,25_000_000)
    if info:
        if 'size' in info:assert len(data)==info['size'],(p,len(data),info['size'])
        if 'md5' in info:assert hashlib.md5(data).hexdigest()==info['md5']
    p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(data)
    report['source']['files'].append({'path':str(p.relative_to(SRC)),'url':url,'bytes':len(data),'sha256':digest(p),'upstreamMD5':(info or {}).get('md5')})
    return data
src=SRC/'board.gltf';g=json.loads(save(entry['url'],src,entry))
includes=entry.get('include',{})
for obj in g.get('buffers',[])+g.get('images',[]):
    uri=obj.get('uri')
    if not uri or uri.startswith('data:'):continue
    q=urllib.parse.unquote(uri);p=(SRC/q).resolve()
    assert p.is_relative_to(SRC.resolve()) and not urllib.parse.urlparse(uri).scheme,uri
    inf=includes.get(uri) or includes.get(q) or includes.get(Path(q).name)
    if inf is None:
        matches=[v for k,v in includes.items() if Path(k).name==Path(q).name]
        inf=matches[0] if len(matches)==1 else None
    assert isinstance(inf,dict) and 'url' in inf,('unresolved exact upstream dependency',uri,list(includes))
    save(inf['url'],p,inf)
def reset():
    bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
def meshes():return [o for o in bpy.context.scene.objects if o.type=='MESH']
def points(os):return [o.matrix_world@v.co for o in os for v in o.data.vertices]
def bounds(ps):return [[min(p[k] for p in ps) for k in range(3)],[max(p[k] for p in ps) for k in range(3)]]
def select(os):
    bpy.ops.object.select_all(action='DESELECT')
    for o in os:o.select_set(True)
    bpy.context.view_layer.objects.active=os[0]
reset();bpy.ops.import_scene.gltf(filepath=str(src))
os=meshes();assert os
before=bounds(points(os));report['sourceBoundsBlender']=before
# Bake imported transforms, then normalize long side onto game X.
for o in os:
    o.data=o.data.copy();o.data.transform(o.matrix_world);o.parent=None
    from mathutils import Matrix
    o.matrix_world=Matrix.Identity(4)
select(os)
if len(os)>1:bpy.ops.object.join()
o=bpy.context.object;assert o.type=='MESH'
lo,hi=bounds(points([o]));sx,sy,sz=[hi[k]-lo[k] for k in range(3)]
if sy>sx:
    for v in o.data.vertices:v.co.x,v.co.y=v.co.y,-v.co.x
lo,hi=bounds(points([o]));dim=[hi[k]-lo[k] for k in range(3)]
assert all(v>0 for v in dim),dim
# Board geometry fits measured worktop; preserve bevel/groove and UVs.
for v in o.data.vertices:
    v.co.x=(v.co.x-(lo[0]+hi[0])/2)*.42/dim[0]
    v.co.y=(v.co.y-(lo[1]+hi[1])/2)*.26/dim[1]
    v.co.z=(v.co.z-lo[2])*.018/dim[2]
# A2 R2 measured interior top at 15.17–16.53mm, below 18mm rim.
# Bring only the interior working face to a bounded 17.5mm plane.
# Keep the groove, rim, underside, UVs and outline intact.
def taper(v,inner,outer):
    t=max(0.,min(1.,(outer-abs(v))/(outer-inner)))
    return t*t*(3-2*t)
adjusted=0;max_lift=0.
for v in o.data.vertices:
    x,y,z=v.co
    if z<.013:continue
    weight=taper(x,.15,.18)*taper(y,.105,.113)
    lift=max(0.,.0175-z)*weight
    if lift>0:
        v.co.z+=lift;adjusted+=1;max_lift=max(max_lift,lift)
assert adjusted>0 and max_lift<=.0045
report['workingFaceAdaptation']={'vertices':adjusted,'maxLift':max_lift,'targetHeight':.0175,'rimAndUndersideUnchanged':True}
o.name='Cutting board';o.data.update()
o.data.calc_loop_triangles();initial=len(o.data.loop_triangles)
# Do not decimate this already small source unless strictly necessary.
assert initial<=6000,initial
report['sourceTriangles']=initial
report['textureResize']=[]
for im in bpy.data.images:
    if im.type!='IMAGE' or not im.has_data or im.name in ('Render Result','Viewer Node'):continue
    w,h=im.size
    if max(w,h)>512:
        im.scale(max(1,round(w*512/max(w,h))),max(1,round(h*512/max(w,h))))
        im.pack()
    report['textureResize'].append({'name':im.name,'source':[w,h],'output':list(im.size)})
glb=OUT/'cutting-board-A2.glb'
select([o]);bpy.ops.export_scene.gltf(filepath=str(glb),export_format='GLB',use_selection=True,export_image_format='AUTO',export_texcoords=True,export_normals=True)
# Blender's exporter may retain original packed 1k JPEG bytes even after
# Image.scale()/pack(). Enforce actual embedded texture budget on the GLB,
# preserving every non-image buffer view verbatim.
from PIL import Image
import io
original=glb.read_bytes()
assert original[:4]==b'glTF'
magic,version,total,n,jtype=struct.unpack_from('<4sIIII',original)
assert version==2 and total==len(original) and jtype==0x4e4f534a
doc=json.loads(original[20:20+n])
bn,bt=struct.unpack_from('<II',original,20+n)
assert bt==0x004e4942 and 28+n+bn==len(original)
data=original[28+n:]
assert len(doc['buffers'])==1 and all(v.get('buffer',0)==0 for v in doc['bufferViews'])
image_views={im['bufferView']:im for im in doc['images']}
assert len(image_views)==len(doc['images'])
assert not set(image_views)&{a['bufferView'] for a in doc['accessors']}
out=bytearray();report['actualTextureOptimization']=[]
for i,v in enumerate(doc['bufferViews']):
    start=v.get('byteOffset',0);old=data[start:start+v['byteLength']]
    assert len(old)==v['byteLength']
    payload=old
    if i in image_views:
        im=image_views[i];name=im.get('name','')
        assert im.get('mimeType')=='image/jpeg',im
        if '_nor_' in name:cap,quality=512,92
        elif '_diff_' in name:cap,quality=512,88
        elif '_arm_' in name:cap,quality=256,90
        else:raise AssertionError(('unknown image role',name))
        with Image.open(io.BytesIO(old)) as src:
            assert src.mode=='RGB',src.mode
            w,h=src.size
            size=(max(1,round(w*min(1,cap/max(w,h)))),max(1,round(h*min(1,cap/max(w,h)))))
            resized=src.resize(size,Image.Resampling.LANCZOS)
            dest=io.BytesIO();resized.save(dest,format='JPEG',quality=quality,subsampling=0,optimize=True)
            payload=dest.getvalue()
        with Image.open(io.BytesIO(payload)) as verify:assert verify.size==size
        report['actualTextureOptimization'].append({'name':name,'sourceSize':[w,h],'outputSize':list(size),'sourceBytes':len(old),'outputBytes':len(payload),'jpegQuality':quality})
    out.extend(b'\0'*(-len(out)%4))
    v['byteOffset']=len(out);v['byteLength']=len(payload);out.extend(payload)
    if i not in image_views:assert bytes(out[v['byteOffset']:])==old
assert len(report['actualTextureOptimization'])==3
out.extend(b'\0'*(-len(out)%4));doc['buffers'][0]['byteLength']=len(out)
js=json.dumps(doc,separators=(',',':'),ensure_ascii=True).encode();js+=b' '*(-len(js)%4)
raw=struct.pack('<4sIIII',b'glTF',2,28+len(js)+len(out),len(js),0x4e4f534a)+js+struct.pack('<II',len(out),0x004e4942)+out
assert len(raw)<=650_000,('payload',len(raw))
glb.write_bytes(raw)
n=len(js)
report['originalExportBytes']=len(original)
assert len(doc['meshes'])==1 and len(doc['materials'])<=2
triangles=sum(doc['accessors'][p['indices']]['count']//3 for m in doc['meshes'] for p in m['primitives'])
assert triangles<=6000
report.update({'bytes':len(raw),'sha256':digest(glb),'triangles':triangles,'materials':len(doc['materials']),'images':len(doc.get('images',[])),'budgetTargetBytes':100*1024,'budgetCeilingBytes':650000})
# Verify embedded image dimensions, not only Blender's in-memory resize.
from PIL import Image
import io
for im in doc.get('images',[]):
    v=doc['bufferViews'][im['bufferView']]
    start=28+n+v.get('byteOffset',0)
    with Image.open(io.BytesIO(raw[start:start+v['byteLength']])) as pic:
        assert max(pic.size)<=512,pic.size
        im['verifiedSize']=list(pic.size)
report['embeddedImages']=[{'size':i['verifiedSize'],'type':i.get('mimeType')} for i in doc.get('images',[])]
reset();bpy.ops.import_scene.gltf(filepath=str(glb))
board=meshes();assert board
def make_bvh(os):
    vs=[];ts=[]
    for o in os:
        start=len(vs);vs.extend(o.matrix_world@v.co for v in o.data.vertices);o.data.calc_loop_triangles()
        ts.extend(tuple(start+i for i in t.vertices) for t in o.data.loop_triangles)
    return BVHTree.FromPolygons(vs,ts,all_triangles=True)
bb=bounds(points(board));report['reimportBoundsBlender']=bb
assert abs(bb[0][2])<.0001 and abs(bb[1][2]-.018)<.0001
bvh=make_bvh(board)
def hit(b,x,z,up=False):
    p,normal,index,distance=b.ray_cast(Vector((x,-z,-2 if up else 2)),Vector((0,0,1 if up else -1)),4)
    return None if p is None else float(p.z)
# Existing exact stage, original mesh triangles and licensed textures, not invented plane.
workpath=Path('assets/furniture/meshy-room-v2/prep.oak.b1-81b9e607.glb')
assert hashlib.sha256(workpath.read_bytes()).hexdigest()=='81b9e607115463899cc1e0cf3f24de98e476aec767a66a732e909f7e1ef2b0ac'
bpy.ops.import_scene.gltf(filepath=str(workpath.resolve()))
work=[o for o in meshes() if o not in board];assert work
wbvh=make_bvh(work)
for o in work:bpy.data.objects.remove(o,do_unlink=True)
bpy.context.view_layer.update()
# Find supported placement close to established contact coordinates.
# Board-only diagnostics: no runtime trajectory or acceptance threshold is changed.
options=[]
for cz in [-.269,-.265,-.260,-.255,-.250]:
    cx=-.17
    if cz-.13<-.400:continue
    samples=[];quadrants=[[],[],[],[]]
    for i in range(21):
        for j in range(13):
            x=-.20+i*.02;z=-.12+j*.02
            by=hit(bvh,x,z,True);wy=hit(wbvh,cx+x,cz+z)
            if by is None or wy is None:continue
            val=wy-by;samples.append(val);quadrants[(1 if x>=0 else 0)+(2 if z>=0 else 0)].append(val)
    if len(samples)<240 or any(not q for q in quadrants):continue
    bottom=max(samples)
    support=[min(bottom-v for v in q) for q in quadrants]
    for dz in [0,.005,.010,.015,.020,.025,.030,.035]:
        top=[]
        for z in [-.38+dz,-.355+dz]:
            for i in range(48):
                y=hit(bvh,-.17+.025*math.sin(i*2*math.pi/48)-cx,z-cz)
                if y is not None:top.append(y)
        if len(top)!=96:continue
        row={'center':[cx,bottom,cz],'supportSamples':len(samples),'maxSupportGap':bottom-min(samples),'quadrantMinGaps':support,'tipZAdjustment':dz,'tipTopLocal':[min(top),max(top)],'globalTop':bottom+bb[1][2]}
        row['pass']=max(support)<=.002 and max(top)-min(top)<=.0015 and min(top)>=bb[1][2]-.0015
        options.append(row)
passing=[r for r in options if r['pass']]
report['placementCandidates']=options
report['placement']=min(passing,key=lambda r:(r['tipZAdjustment'],abs(r['center'][2]+.269))) if passing else None
if report['placement']:
    report['placement']['proposedStrokeHeightOffset']=report['placement']['globalTop']+.006-.951
# Actual A2 knife geometry: verify full vertex sweep in rigid 45-degree pose.
knife=Path('assets/props/chef-knife-a2-b7ca78a3.glb').read_bytes()
kn=struct.unpack_from('<I',knife,12)[0];kd=json.loads(knife[20:20+kn]);ka=kd['accessors'][0];kv=kd['bufferViews'][ka['bufferView']]
kp=list(struct.iter_unpack('<3f',knife[28+kn+kv.get('byteOffset',0):28+kn+kv.get('byteOffset',0)+kv['byteLength']]))
assert len(kp)==123
if report['placement']:
    r=report['placement'];mins=[];top=r['globalTop'];c=math.sqrt(.5)
    for z in [-.38,-.355]:
        for i in range(48):
            y=.951+r['proposedStrokeHeightOffset']+.065*(1+math.cos(i*2*math.pi/48))/2
            mins.extend(y+c*(p[1]+.0605)-c*(p[2]-.20)-top for p in kp)
    assert min(mins)>=.0059
    report['knifeSweep']={'vertexSamples':len(mins),'minimumClearanceAboveMaxBoardTop':min(mins)}
report['status']='GEOMETRY_CANDIDATE_PASS' if passing else 'GEOMETRY_HOLD'
# Render reimported candidate only, not a catalog promotional picture.
sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.samples=16;sc.cycles.use_denoising=True
sc.render.resolution_x=560;sc.render.resolution_y=420;sc.render.resolution_percentage=100
sc.world.use_nodes=True;sc.world.node_tree.nodes['Background'].inputs[0].default_value=(.62,.66,.72,1)
sc.world.node_tree.nodes['Background'].inputs[1].default_value=.5
sc.view_settings.view_transform='AgX';sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGBA';sc.render.film_transparent=True
for pos,power,size in [((.6,-.4,.8),45,.7),((-.5,.3,.5),25,.6),((0,.7,.5),35,.5)]:
    bpy.ops.object.light_add(type='AREA',location=pos);l=bpy.context.object;l.data.energy=power;l.data.size=size;l.rotation_euler=(-l.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add();cam=bpy.context.object;cam.data.type='ORTHO';cam.data.ortho_scale=.57;sc.camera=cam
for label,pos in [('three-quarter',(.55,-.7,.65)),('top',(.0,.01,1.1))]:
    cam.location=pos;cam.rotation_euler=(Vector((0,0,.009))-cam.location).to_track_quat('-Z','Y').to_euler()
    sc.render.filepath=str(OUT/(label+'.png'));bpy.ops.render.render(write_still=True)
report['renders']={p.name:{'sha256':digest(p),'bytes':p.stat().st_size} for p in OUT.glob('*.png')}
report['limitations']='Static mesh and rigid knife only; live WebKit four-rig reach/hold/stock/ingredient support and owner art acceptance still required. No runtime edits.'
(OUT/'report.json').write_text(json.dumps(report,indent=2))
print('KPROP02_AUTHORING '+json.dumps({k:v for k,v in report.items() if k!='placementCandidates'}),flush=True)
