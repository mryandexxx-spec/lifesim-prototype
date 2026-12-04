"""KPROP04B1 grain props: actual catalog GLB, support and export inspection."""
import bpy, hashlib, json, math, struct, tempfile, urllib.request, urllib.parse
from pathlib import Path
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
assert bpy.app.version[:3]==(4,5,0)
OUT=Path('kprop04-grains-result').resolve();OUT.mkdir(exist_ok=True)
SRC=Path(tempfile.mkdtemp())
MANIFEST='https://3dassets.dev/api/v1/packs/fresh-produce-and-groceries'
SPECS=[('flour','24425',69064,1388,.75),('rice','24424',119156,2416,.8),('spaghetti','24423',91904,1848,.88)]
def sha(b):return hashlib.sha256(b).hexdigest()
def get(url,host,limit):
    with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'LifeSim CC0 asset authoring'}),timeout=45) as f:
        assert urllib.parse.urlparse(f.url).scheme=='https' and urllib.parse.urlparse(f.url).hostname==host
        raw=f.read(limit+1)
    assert len(raw)<=limit
    return raw
raw=get(MANIFEST,'3dassets.dev',4000000)
catalog={str(a['id']):a for a in json.loads(raw)['data']['assets']}
report={'manifest':MANIFEST,'manifestSHA256':sha(raw),'variants':[]}
def parse(raw):
    magic,ver,total,n,t=struct.unpack_from('<4sIIII',raw)
    assert magic==b'glTF' and ver==2 and total==len(raw) and t==0x4e4f534a
    return json.loads(raw[20:20+n])
def tris(j):
    return sum(j['accessors'][p['indices']]['count']//3 if 'indices'in p else j['accessors'][p['attributes']['POSITION']]['count']//3 for m in j['meshes'] for p in m['primitives'])
def meshes():return [o for o in bpy.context.scene.objects if o.type=='MESH']
def points(os):return [o.matrix_world@v.co for o in os for v in o.data.vertices]
def bounds(ps):return [[min(p[k] for p in ps) for k in range(3)],[max(p[k] for p in ps) for k in range(3)]]
def select(os):
    bpy.ops.object.select_all(action='DESELECT')
    for o in os:o.select_set(True)
    bpy.context.view_layer.objects.active=os[0]
def load(path):
    before=set(meshes());bpy.ops.import_scene.gltf(filepath=str(path.resolve()))
    os=[o for o in meshes() if o not in before];assert os
    return os
def bvh(os):
    vs=[];ts=[]
    for o in os:
        start=len(vs);vs.extend(o.matrix_world@v.co for v in o.data.vertices);o.data.calc_loop_triangles()
        ts.extend(tuple(start+i for i in t.vertices) for t in o.data.loop_triangles)
    return BVHTree.FromPolygons(vs,ts,all_triangles=True)
def hit(b,x,y,up=False):
    p,n,i,d=b.ray_cast(Vector((x,y,-2 if up else 2)),Vector((0,0,1 if up else -1)),4)
    return None if p is None else float(p.z)
def gap(a,b):return math.sqrt(sum(max(l2-h1,l1-h2,0.)**2 for l1,h1,l2,h2 in zip(*a,*b)))
def checked(path,digest):
    p=Path(path);assert sha(p.read_bytes())==digest;return load(p)
def remove(os):
    for o in os:bpy.data.objects.remove(o,do_unlink=True)
def move(os,delta):
    selected=set(os)
    for o in os:
        if o.parent not in selected:o.location+=Vector(delta)
    bpy.context.view_layer.update()
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
work=checked('assets/furniture/meshy-room-v2/prep.oak.b1-81b9e607.glb','81b9e607115463899cc1e0cf3f24de98e476aec767a66a732e909f7e1ef2b0ac')
support=bvh(work)
board=checked('assets/props/cutting-board-a2-528c764a.glb','528c764a6e68ce6cb8cb6228f5ce2d96ffd6e9df7e69532a512fb7d4250a80eb')
bowl=checked('assets/props/prep-bowl-a1-0062fdf0.glb','0062fdf0b5a4796bb3e7868e3e0217f1fbeded5b90cb9a0870024fff2066b485')
move(board,(-.17,.269,.9443504810333252));move(bowl,(.26,.21,.9448432922363281))
boardBounds=bounds(points(board));bowlBounds=bounds(points(bowl))
sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.samples=16;sc.cycles.use_denoising=True
sc.render.resolution_x=720;sc.render.resolution_y=480;sc.render.resolution_percentage=100
sc.world.use_nodes=True;sc.world.node_tree.nodes['Background'].inputs[0].default_value=(.62,.66,.72,1);sc.world.node_tree.nodes['Background'].inputs[1].default_value=.5
sc.view_settings.view_transform='AgX';sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGBA';sc.render.film_transparent=True
for pos,power,size in [((.6,1.3,1.8),80,.8),((-.7,-.5,1.7),55,.7),((0,-.8,1.8),60,.6)]:
    bpy.ops.object.light_add(type='AREA',location=pos);l=bpy.context.object;l.data.energy=power;l.data.size=size;l.rotation_euler=(Vector((0,0,.98))-l.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add();cam=bpy.context.object;cam.data.type='ORTHO';cam.data.ortho_scale=1.30;sc.camera=cam
for name,id,nbytes,ntris,scale in SPECS:
    a=catalog[id];url='https://cdn.3dassets.dev/assets/'+id+'/v1/model.glb'
    assert a['cdnUrl']==url and a['license']['slug']=='cc0-1.0' and a['status']=='published'
    assert a['stats']['triangles']==ntris and a['stats']['fileSize']==nbytes
    raw=get(url,'cdn.3dassets.dev',500000);assert len(raw)==nbytes
    j=parse(raw);assert tris(j)==ntris and not j.get('images') and not j.get('animations')
    path=SRC/(name+'.glb');path.write_bytes(raw);os=load(path)
    matrices=[o.matrix_world.copy() for o in os]
    for o,matrix in zip(os,matrices):
        o.data=o.data.copy();o.data.transform(matrix);o.parent=None;o.matrix_world=Matrix.Identity(4)
    bpy.context.view_layer.update();lo,hi=bounds(points(os))
    for o in os:
        for v in o.data.vertices:
            v.co.x=(v.co.x-(lo[0]+hi[0])/2)*scale
            v.co.y=(v.co.y-(lo[1]+hi[1])/2)*scale
            v.co.z=(v.co.z-lo[2])*scale
        o.data.update()
    bpy.context.view_layer.update();select(os);bpy.ops.object.join();o=bpy.context.object;o.name='LifeSim grain '+name
    o.data.transform(o.matrix_world);o.matrix_world=Matrix.Identity(4);bpy.context.view_layer.update()
    out=OUT/('prep-grain-'+name+'-A1.glb')
    bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',use_selection=True,export_image_format='AUTO',export_normals=True)
    b=out.read_bytes();doc=parse(b)
    assert tris(doc)==ntris and len(doc['meshes'])==1 and len(doc['materials'])<=4 and not doc.get('images')
    assert not set(doc.get('extensionsRequired',[]))&{'KHR_mesh_quantization','KHR_draco_mesh_compression','EXT_meshopt_compression'}
    remove([o]);os=load(out);assert len(os)==1
    bb=bounds(points(os));local=bvh(os);samples=[];qs=[[],[],[],[]]
    for i in range(41):
        for k in range(31):
            x=bb[0][0]+(bb[1][0]-bb[0][0])*i/40;y=bb[0][1]+(bb[1][1]-bb[0][1])*k/30
            bottom=hit(local,x,y,True)
            if bottom is None:continue
            top=hit(support,x-.17,y-.16)
            assert top is not None,('overhang',name,x,y)
            d=top-bottom;samples.append(d);qs[(x>=0)+2*(y>=0)].append(d)
    assert len(samples)>50 and all(qs)
    height=max(samples);qgap=[min(height-v for v in q) for q in qs]
    move(os,(-.17,-.16,height));world=bounds(points(os));gBoard=gap(world,boardBounds);gBowl=gap(world,bowlBounds)
    checks={'budget':len(b)<=160*1024 and ntris<=2500,'bounds':bb[1][0]-bb[0][0]<=.24 and bb[1][1]-bb[0][1]<=.12 and bb[1][2]-bb[0][2]<=.19 and abs(bb[0][2])<=.001,'support':.940<=height<=.950 and max(qgap)<=.003,'board':gBoard>=.12,'bowl':gBowl>=.10,'frontClear':world[1][1]<=-.07}
    rec={'name':name,'source':{'id':id,'url':url,'page':a['url'],'license':a['license']['slug'],'sha256':sha(raw),'bytes':len(raw),'triangles':ntris},'sha256':sha(b),'bytes':len(b),'triangles':tris(doc),'materials':len(doc['materials']),'boundsBlender':bb,'centerGame':[-.17,height,.16],'supportSamples':len(samples),'quadrantMinGaps':qgap,'boardGap':gBoard,'bowlGap':gBowl,'checks':checks,'status':'GEOMETRY_CANDIDATE_PASS' if all(checks.values()) else 'GEOMETRY_HOLD'}
    cam.location=(.76,1.25,1.85);cam.rotation_euler=(Vector((0,0,.99))-cam.location).to_track_quat('-Z','Y').to_euler()
    render=OUT/(name+'.png');sc.render.filepath=str(render);bpy.ops.render.render(write_still=True)
    rec['render']={'sha256':sha(render.read_bytes()),'bytes':render.stat().st_size}
    report['variants'].append(rec);remove(os)
report['status']='GEOMETRY_CANDIDATE_PASS' if all(v['status']=='GEOMETRY_CANDIDATE_PASS' for v in report['variants']) else 'GEOMETRY_HOLD'
report['limitations']='Static mutually exclusive grain packages; live rigs and art acceptance pending. Dairy and herbs not covered.'
(OUT/'report.json').write_text(json.dumps(report,indent=2));print('KPROP04B1_AUTHORING '+json.dumps(report),flush=True)
