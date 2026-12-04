"""KPROP04A: exact CC0 chopped produce, static authoring only."""
import bpy, hashlib, json, math, struct, tempfile, urllib.request, urllib.parse
from pathlib import Path
from PIL import Image
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
assert bpy.app.version[:3]==(4,5,0)
OUT=Path('kprop04-result').resolve();OUT.mkdir(exist_ok=True)
SRC=Path(tempfile.mkdtemp(prefix='kprop04-'))
BASE='https://raw.githubusercontent.com/KayKit-Game-Assets/KayKit-Restaurant-Bits-1.0/153c8a7535b48237854cb54ff6890679f8c574d1/'
DIR='addons/kaykit_restaurant_bits/Assets/gltf/'
# Coordinates relative to measured board center, in game X,Z. These are
# separate prepared clusters, never simulation stock units.
SPECS=[
 ('carrot_chopped','7982a23f2f34aed8041196344912c4b04e50b0b1','167ece1ba317476e6fbc5043ea444d8f6bcbc798',534,[-.115,.015],[.095,.028,.045]),
 ('onion_chopped','c54a8ea7d3d696b04f9cab1e2e08d9373b686892','ed9e549ebacfaa3aad23ffe7392b9827b5ffdbda',704,[-.015,.064],[.090,.028,.050]),
 ('potato_chopped','8bb2e1ea557a91c79c86945ddf452940121d277c','073997a9aaebcab8d317448ecc551486cb24ceeb',308,[.115,.015],[.080,.025,.050]),
 ('tomato_slices','f8ed3aecabdf66bde18429f53ac5c39528d0c888','54d82150f41777ea80b626ff7f245942d005a35a',476,[0.,-.030],[.075,.019,.050])]
report={'source':{'repo':BASE,'license':'CC0','files':[]},'status':'AUTHORING_ONLY'}
def sha(b):return hashlib.sha256(b).hexdigest()
def get(path,blob):
    with urllib.request.urlopen(urllib.request.Request(BASE+path,headers={'User-Agent':'LifeSim CC0 asset authoring'}),timeout=45) as f:
        assert urllib.parse.urlparse(f.url).hostname=='raw.githubusercontent.com'
        b=f.read(2_000_001)
    assert len(b)<=2_000_000 and hashlib.sha1(f'blob {len(b)}\0'.encode()+b).hexdigest()==blob,path
    report['source']['files'].append({'path':path,'blob':blob,'sha256':sha(b),'bytes':len(b)})
    return b
lic=get('LICENSE.txt','dea6eaef2b7c6df89543e6c911184acdee4b4354')
assert b'CC0' in lic
atlas=get(DIR+'restaurantbits_texture.png','9ecd59c7d79d45ee7de2e6b7a05a2c0039a04c79')
(SRC/'restaurantbits_texture.png').write_bytes(atlas)
source_data=[];all_uv=[]
for name,gs,bs,tris,center,dim in SPECS:
    stem='food_ingredient_'+name
    g=json.loads(get(DIR+stem+'.gltf',gs));b=bytearray(get(DIR+stem+'.bin',bs))
    p=g['meshes'][0]['primitives'][0];assert g['accessors'][p['indices']]['count']==tris*3
    uv=g['accessors'][p['attributes']['TEXCOORD_0']];v=g['bufferViews'][uv['bufferView']]
    assert uv['componentType']==5126 and uv['type']=='VEC2' and v.get('byteStride',8)==8
    offset=v.get('byteOffset',0)+uv.get('byteOffset',0)
    vals=[struct.unpack_from('<2f',b,offset+8*i) for i in range(uv['count'])]
    all_uv+=vals;source_data.append((stem,g,b,uv,offset,vals))
# Lossless crop only; if the union spans most of the atlas, retain exact
# pixels rather than destroy small food markings.
with Image.open(SRC/'restaurantbits_texture.png') as im:
    w,h=im.size;assert (w,h)==(1024,1024)
    ext=[min(u[0] for u in all_uv)*w,min(u[1] for u in all_uv)*h,max(u[0] for u in all_uv)*w,max(u[1] for u in all_uv)*h]
    dims=[w,h];orig=[0,0]
    for k,n in enumerate([w,h]):
        l=max(0,math.floor(ext[k])-8);hi=min(n,math.ceil(ext[k+2])+8)
        d=2**math.ceil(math.log2(max(16,hi-l)))
        dims[k]=min(d,n);orig[k]=min(l,n-dims[k])
    im.crop((orig[0],orig[1],orig[0]+dims[0],orig[1]+dims[1])).save(SRC/'restaurantbits_texture.png',optimize=True)
report['atlas']={'source':[w,h],'crop':[orig[0],orig[1],*dims],'lossless':True,'maxTextureTarget512Met':max(dims)<=512}
for stem,g,b,uv,offset,vals in source_data:
    for i,(u,v) in enumerate(vals):
        x=(u*w-orig[0])/dims[0];y=(v*h-orig[1])/dims[1]
        assert 0<=x<=1 and 0<=y<=1
        struct.pack_into('<2f',b,offset+8*i,x,y)
    uv.pop('min',None);uv.pop('max',None)
    (SRC/(stem+'.gltf')).write_text(json.dumps(g));(SRC/(stem+'.bin')).write_bytes(b)
def reset():
    bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
def meshes():return [o for o in bpy.context.scene.objects if o.type=='MESH']
def points(os):return [o.matrix_world@v.co for o in os for v in o.data.vertices]
def bounds(ps):return [[min(p[k] for p in ps) for k in range(3)],[max(p[k] for p in ps) for k in range(3)]]
def select(os):
    bpy.ops.object.select_all(action='DESELECT')
    for o in os:o.select_set(True)
    bpy.context.view_layer.objects.active=os[0]
def bvh(os):
    vs=[];ts=[]
    for o in os:
        start=len(vs);vs.extend(o.matrix_world@v.co for v in o.data.vertices);o.data.calc_loop_triangles()
        ts.extend(tuple(start+i for i in t.vertices) for t in o.data.loop_triangles)
    return BVHTree.FromPolygons(vs,ts,all_triangles=True)
def hit(b,x,y,up=False):
    p,n,i,d=b.ray_cast(Vector((x,y,-2 if up else 2)),Vector((0,0,1 if up else -1)),4)
    return None if p is None else float(p.z)
def parse(raw):
    magic,ver,total,n,t=struct.unpack_from('<4sIIII',raw)
    assert magic==b'glTF' and ver==2 and total==len(raw) and t==0x4e4f534a
    j=json.loads(raw[20:20+n]);bn,bt=struct.unpack_from('<II',raw,20+n)
    assert bt==0x004e4942 and 28+n+bn==len(raw)
    return j,raw[28+n:]
def positions(raw):
    j,b=parse(raw);assert len(j['meshes'])==1 and len(j['meshes'][0]['primitives'])==1
    a=j['accessors'][j['meshes'][0]['primitives'][0]['attributes']['POSITION']]
    v=j['bufferViews'][a['bufferView']];off=v.get('byteOffset',0)+a.get('byteOffset',0)
    assert a['componentType']==5126 and a['type']=='VEC3'
    return [struct.unpack_from('<3f',b,off+i*v.get('byteStride',12)) for i in range(a['count'])]
boardpath=Path('assets/props/cutting-board-a2-528c764a.glb')
assert sha(boardpath.read_bytes())=='528c764a6e68ce6cb8cb6228f5ce2d96ffd6e9df7e69532a512fb7d4250a80eb'
reset();bpy.ops.import_scene.gltf(filepath=str(boardpath.resolve()));board=meshes();assert len(board)==1
support=bvh(board);boardBounds=bounds(points(board))
food=[];groups=[];material=None
for name,gs,bs,nt,center,dim in SPECS:
    before=set(meshes());bpy.ops.import_scene.gltf(filepath=str(SRC/('food_ingredient_'+name+'.gltf')))
    os=[o for o in meshes() if o not in before];assert len(os)==1
    o=os[0];o.data=o.data.copy();o.data.transform(o.matrix_world);o.parent=None;o.matrix_world=Matrix.Identity(4)
    lo,hi=bounds(points([o]));assert all(hi[k]>lo[k] for k in range(3))
    # Blender coordinates x,-game-z,game-y. Fit each existing food cluster.
    for v in o.data.vertices:
        v.co.x=(v.co.x-(lo[0]+hi[0])/2)*dim[0]/(hi[0]-lo[0])+center[0]
        v.co.y=(v.co.y-(lo[1]+hi[1])/2)*dim[2]/(hi[1]-lo[1])-center[1]
        v.co.z=(v.co.z-lo[2])*dim[1]/(hi[2]-lo[2])
    o.data.update();bpy.context.view_layer.update()
    assert len(o.data.materials)==1
    if material is None:material=o.data.materials[0]
    else:o.data.materials[0]=material
    o.name=name
    bb=bounds(points([o]));surface=bvh([o]);samples=[]
    for i in range(41):
        for k in range(31):
            x=bb[0][0]+(bb[1][0]-bb[0][0])*i/40;y=bb[0][1]+(bb[1][1]-bb[0][1])*k/30
            bottom=hit(surface,x,y,True)
            if bottom is None:continue
            top=hit(support,x,y)
            assert top is not None,('ingredient overhang',name,x,y)
            samples.append(top-bottom)
    assert len(samples)>50
    height=max(samples);assert .012<=height<=.020,(name,height)
    for v in o.data.vertices:v.co.z+=height
    o.data.update();bpy.context.view_layer.update()
    bb=bounds(points([o]))
    # Game space, relative to board center. Keep each cluster's actual bounds.
    lo=[bb[0][0],bb[0][2],-bb[1][1]];hi=[bb[1][0],bb[1][2],-bb[0][1]]
    groups.append({'name':name,'bounds':[lo,hi],'supportSamples':len(samples),'offsetY':height,'nearContactSamples':sum(height-v<=.002 for v in samples)})
    food.append(o)
# Conservative independent cluster and blade AABB separation.
def gap(a,b):
    return math.sqrt(sum(max(l2-h1,l1-h2,0.)**2 for l1,h1,l2,h2 in zip(*a,*b)))
pairgap=min(gap(a['bounds'],b['bounds']) for i,a in enumerate(groups) for b in groups[i+1:])
knife=Path('assets/props/chef-knife-a2-b7ca78a3.glb').read_bytes();kp=positions(knife);assert len(kp)==123
c=math.sqrt(.5);mingap=math.inf
for z in [-.375,-.350]:
    for i in range(48):
        t=i*2*math.pi/48;x0=-.17-.025*math.sin(t);y0=.951+.017350480258464862+.065*(1+math.cos(t))/2
        pp=[(x0+x+.17,y0+c*(y+.0605)-c*(zz-.20)-.9443504810333252,z+c*(y+.0605)+c*(zz-.20)+.269) for x,y,zz in kp]
        box=bounds(pp)
        mingap=min(mingap,*(gap(box,g['bounds']) for g in groups))
report['groups']=groups;report['clusterMinAabbGap']=pairgap;report['knifeSweep']={'vertexSamples':96*123,'minAabbGap':mingap}
select(food);bpy.ops.object.join();o=bpy.context.object;o.name='LifeSim chopped vegetables A1'
glb=OUT/'prep-vegetables-A1.glb'
bpy.ops.export_scene.gltf(filepath=str(glb),export_format='GLB',use_selection=True,export_image_format='AUTO',export_texcoords=True,export_normals=True)
raw=glb.read_bytes();doc,data=parse(raw)
nt=sum(doc['accessors'][p['indices']]['count']//3 for m in doc['meshes'] for p in m['primitives'])
assert len(doc['meshes'])==1 and len(doc['materials'])==1 and nt==2022
report.update(bytes=len(raw),sha256=sha(raw),triangles=nt,materials=len(doc['materials']))
import io
report['embeddedImages']=[]
for im in doc['images']:
    v=doc['bufferViews'][im['bufferView']];off=v.get('byteOffset',0)
    with Image.open(io.BytesIO(data[off:off+v['byteLength']])) as pic:
        assert list(pic.size)==dims
        report['embeddedImages'].append({'size':list(pic.size),'bytes':v['byteLength']})
# Render the reimported kit on the exact approved board, not the pre-export mesh.
bpy.data.objects.remove(o,do_unlink=True);bpy.ops.import_scene.gltf(filepath=str(glb));food=[o for o in meshes() if o not in board]
assert len(food)==1
bb=bounds(points(food));report['reimportBoundsBlender']=bb
checks={'budget':len(raw)<=160*1024 and nt<=2500,'support':all(g['nearContactSamples']>0 for g in groups),'knife':mingap>=.003,'clusters':pairgap>=.002}
report['checks']=checks;report['status']='GEOMETRY_CANDIDATE_PASS' if all(checks.values()) else 'GEOMETRY_HOLD'
sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.samples=16;sc.cycles.use_denoising=True
sc.render.resolution_x=720;sc.render.resolution_y=480;sc.render.resolution_percentage=100
sc.world.use_nodes=True;sc.world.node_tree.nodes['Background'].inputs[0].default_value=(.62,.66,.72,1);sc.world.node_tree.nodes['Background'].inputs[1].default_value=.5
sc.view_settings.view_transform='AgX';sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGBA';sc.render.film_transparent=True
for pos,power,size in [((.6,-.4,.8),45,.7),((-.5,.3,.5),25,.6),((0,.7,.5),35,.5)]:
    bpy.ops.object.light_add(type='AREA',location=pos);l=bpy.context.object;l.data.energy=power;l.data.size=size;l.rotation_euler=(-l.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add();cam=bpy.context.object;cam.data.type='ORTHO';cam.data.ortho_scale=.55;sc.camera=cam
for label,pos in [('three-quarter',(.55,.7,.65)),('top',(0,.01,1.1))]:
    cam.location=pos;cam.rotation_euler=(Vector((0,0,.02))-cam.location).to_track_quat('-Z','Y').to_euler()
    sc.render.filepath=str(OUT/(label+'.png'));bpy.ops.render.render(write_still=True)
report['renders']={p.name:{'sha256':sha(p.read_bytes()),'bytes':p.stat().st_size} for p in OUT.glob('*.png')}
report['limitations']='Static prepared vegetables adjacent to knife path, not slice deformation or complete nine-recipe coverage; live rig and owner ART pending.'
(OUT/'report.json').write_text(json.dumps(report,indent=2));print('KPROP04A_AUTHORING '+json.dumps(report),flush=True)
