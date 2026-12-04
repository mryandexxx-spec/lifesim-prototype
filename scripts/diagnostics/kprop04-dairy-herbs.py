"""KPROP04B1 grain props: actual catalog GLB, support and export inspection."""
import bpy, hashlib, json, math, struct, tempfile, urllib.request, urllib.parse
from pathlib import Path
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
assert bpy.app.version[:3]==(4,5,0)
OUT=Path('kprop04-dairy-herbs-result').resolve();OUT.mkdir(exist_ok=True)
SRC=Path(tempfile.mkdtemp())
MANIFEST='https://3dassets.dev/api/v1/packs/fresh-produce-and-groceries'
SPECS=[('milk','24391',236,.85,.30,.16),('cream','24392',512,1.,.30,.16),('herbs','24389',None,1.,.07,.16)]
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

def compact_exact(raw):
    # Source is untextured, nonanimated and uses only float POSITION/NORMAL.
    # Preserve every indexed corner byte for byte; share identical vertices.
    doc=parse(raw);n=struct.unpack_from('<I',raw,12)[0];data=raw[28+n:]
    assert len(doc['buffers'])==1 and not doc.get('images') and not doc.get('animations')
    oldviews=doc['bufferViews'];newviews=[];out=bytearray();used=set();before=after=0
    def read(idx,ctype,kind,width):
        a=doc['accessors'][idx];v=oldviews[a['bufferView']]
        assert idx not in used and a['componentType']==ctype and a['type']==kind and not a.get('sparse') and not a.get('normalized') and v.get('byteStride',width)==width
        used.add(idx);off=v.get('byteOffset',0)+a.get('byteOffset',0)
        return [data[off+i*width:off+(i+1)*width] for i in range(a['count'])]
    def write(idx,items,target):
        a=doc['accessors'][idx];payload=b''.join(items)
        out.extend(b'\0'*(-len(out)%4))
        a['bufferView']=len(newviews);a['byteOffset']=0;a['count']=len(items)
        newviews.append({'buffer':0,'byteOffset':len(out),'byteLength':len(payload),'target':target})
        out.extend(payload)
    for m in doc['meshes']:
        for p in m['primitives']:
            assert set(p['attributes'])=={'POSITION','NORMAL'} and p.get('mode',4)==4
            pi=p['attributes']['POSITION'];ni=p['attributes']['NORMAL'];ii=p['indices']
            pos=read(pi,5126,'VEC3',12);norm=read(ni,5126,'VEC3',12);indices=[struct.unpack('<H',x)[0] for x in read(ii,5123,'SCALAR',2)]
            assert len(pos)==len(norm) and set(indices)==set(range(len(pos)))
            original=[(pos[i],norm[i]) for i in indices]
            unique=[];lookup={};mapped=[]
            for key in original:
                if key not in lookup:lookup[key]=len(unique);unique.append(key)
                mapped.append(lookup[key])
            assert len(unique)<=65535 and [unique[i] for i in mapped]==original
            before+=len(pos);after+=len(unique)
            write(pi,[k[0] for k in unique],34962);write(ni,[k[1] for k in unique],34962)
            write(ii,[struct.pack('<H',i) for i in mapped],34963)
            a=doc['accessors'][ii]
            if 'min'in a:a['min']=[min(mapped)]
            if 'max'in a:a['max']=[max(mapped)]
    assert used==set(range(len(doc['accessors'])))
    out.extend(b'\0'*(-len(out)%4));doc['bufferViews']=newviews;doc['buffers'][0]['byteLength']=len(out)
    js=json.dumps(doc,separators=(',',':'),ensure_ascii=True).encode();js+=b' '*(-len(js)%4)
    packed=struct.pack('<4sIIII',b'glTF',2,28+len(js)+len(out),len(js),0x4e4f534a)+js+struct.pack('<II',len(out),0x004e4942)+out
    assert len(packed)<len(raw)
    return packed,{'originalBytes':len(raw),'verticesBefore':before,'verticesAfter':after,'exactIndexedCorners':True}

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

import bmesh
from mathutils import Euler
# Use exact prior accepted exports in the context renders, without modifying them.
prior=Path('kprop04-prior')
grain_specs=[
 ('flour','ad45a511dfd3408ed086f8d24c37721ef51359dd405eaaf247479b8fbac5a0b7',.9449056386947632),
 ('rice','93bd18261a99d24fa9983fa3a317ac3dcfa3137e673f99dde78031ba83dd6b07',.9449061155319214),
 ('spaghetti','045bfb28740d42f3c3352416835da0dc5ce2ffe266c83a5b12844de34327c990',.9448984861373901)]
grainBounds={};grainPaths={}
for key,digest,y in grain_specs:
    path=prior/'grains'/('prep-grain-'+key+'-A1.glb')
    os=checked(path,digest);move(os,(-.17,-.16,y));grainBounds[key]=bounds(points(os));grainPaths[key]=(path,y);remove(os)
vegpath=prior/'vegetables'/'prep-vegetables-A1.glb'
veg=checked(vegpath,'00d650fe49f50fd26ceb773dc376a0975480d1ad79a9744109534380c1f4f45d');move(veg,(-.17,.269,.9443504810333252));vegBounds=bounds(points(veg));remove(veg)
report['priorAccepted']={'grainBoundsBlender':grainBounds,'vegetableBoundsBlender':vegBounds}
boundsBy={};pathsBy={}
def base_color(mat):
    if mat and mat.use_nodes:
        for node in mat.node_tree.nodes:
            if node.type=='BSDF_PRINCIPLED':return tuple(node.inputs['Base Color'].default_value[:3])
    return tuple(mat.diffuse_color[:3]) if mat else (0,0,0)
def extract_herbs(os):
    selected=[];kept=0;discarded=0
    for o in os:
        materials=list(o.data.materials)
        green={i for i,m in enumerate(materials) if (lambda c:c[1]>1.12*c[0] and c[1]>1.12*c[2])(base_color(m))}
        bm=bmesh.new();bm.from_mesh(o.data)
        rejected=[face for face in bm.faces if face.material_index not in green]
        discarded+=len(rejected)
        bmesh.ops.delete(bm,geom=rejected,context='FACES')
        loose=[v for v in bm.verts if not v.link_faces]
        if loose:bmesh.ops.delete(bm,geom=loose,context='VERTS')
        kept+=len(bm.faces)
        if not bm.faces:
            bm.free();remove([o]);continue
        bm.to_mesh(o.data);bm.free();o.data.update()
        selected.append(o)
    assert selected and kept>300 and discarded>0,('foliage selection',kept,discarded)
    report['foliageExtraction']={'keptFaces':kept,'discardedPotSoilFaces':discarded,'materials':[{ 'name':m.name,'rgb':list(base_color(m))} for o in selected for m in o.data.materials if m]}
    # Lay the extracted sprigs on their side, retaining original leaf geometry.
    rot=Matrix.Rotation(math.pi/2,4,'X')
    for o in selected:o.data.transform(rot);o.data.update()
    return selected
for name,id,expected,scale,x,z in SPECS:
    a=catalog[id];url='https://cdn.3dassets.dev/assets/'+id+'/v1/model.glb'
    assert a['cdnUrl']==url and a['license']['slug']=='cc0-1.0' and a['status']=='published'
    nbytes=a['stats']['fileSize'];ntris=a['stats']['triangles']
    assert expected==ntris if expected is not None else 7000<=ntris<=8500
    raw=get(url,'cdn.3dassets.dev',1500000);assert len(raw)==nbytes
    j=parse(raw);assert tris(j)==ntris and not j.get('images') and not j.get('animations')
    path=SRC/(name+'.glb');path.write_bytes(raw);os=load(path)
    matrices=[o.matrix_world.copy() for o in os]
    for o,matrix in zip(os,matrices):
        o.data=o.data.copy();o.data.transform(matrix);o.parent=None;o.matrix_world=Matrix.Identity(4)
    bpy.context.view_layer.update()
    if name=='herbs':os=extract_herbs(os)
    lo,hi=bounds(points(os))
    if name=='herbs':
        scale=min(.12/(hi[0]-lo[0]),.105/(hi[1]-lo[1]),.05/(hi[2]-lo[2]))
    for o in os:
        for v in o.data.vertices:
            v.co.x=(v.co.x-(lo[0]+hi[0])/2)*scale
            v.co.y=(v.co.y-(lo[1]+hi[1])/2)*scale
            v.co.z=(v.co.z-lo[2])*scale
        o.data.update()
    bpy.context.view_layer.update();select(os);bpy.ops.object.join();o=bpy.context.object;o.name='LifeSim '+name
    o.data.transform(o.matrix_world);o.matrix_world=Matrix.Identity(4)
    # Remove unused non-foliage material slots before export.
    bpy.ops.object.material_slot_remove_unused()
    o.data.calc_loop_triangles()
    if name=='herbs' and len(o.data.loop_triangles)>1750:
        mod=o.modifiers.new('Mobile foliage reduction','DECIMATE');mod.ratio=1750/len(o.data.loop_triangles)
        bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.context.view_layer.update();o.data.calc_loop_triangles()
    if name=='herbs':
        # Decimation can remove the original lowest vertex. Rebase the final
        # geometry, then compress only its lower 10 mm to seat the leaves
        # naturally. Strictly increasing piecewise-linear map, no flat or
        # collapsed triangles; preserve the upper silhouette and all materials.
        low=min(v.co.z for v in o.data.vertices)
        high=max(v.co.z for v in o.data.vertices)
        span=high-low
        assert span>.02
        for v in o.data.vertices:
            z0=v.co.z-low
            v.co.z=.35*z0 if z0<=.01 else .0035+(z0-.01)*(span-.0035)/(span-.01)
        o.data.update();bpy.context.view_layer.update()
        report['herbContactCorrection']={'postDecimateOldMin':low,'span':span,'lowerBand':.01,'compression':.35,'maxDisplacement':.0065,'rebase':True}
    out=OUT/('prep-'+name+'-A1.glb')
    bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',use_selection=True,export_image_format='AUTO',export_normals=True)
    b=out.read_bytes();doc=parse(b);nt=tris(doc)
    assert len(doc['meshes'])==1 and len(doc['materials'])<=4 and not doc.get('images')
    assert nt==ntris if name!='herbs' else 300<=nt<=1800
    assert not set(doc.get('extensionsRequired',[]))&{'KHR_mesh_quantization','KHR_draco_mesh_compression','EXT_meshopt_compression'}
    remove([o]);os=load(out);assert len(os)==1
    bb=bounds(points(os));local=bvh(os);samples=[];qs=[[],[],[],[]]
    for i in range(41):
        for k in range(31):
            xx=bb[0][0]+(bb[1][0]-bb[0][0])*i/40;yy=bb[0][1]+(bb[1][1]-bb[0][1])*k/30
            bottom=hit(local,xx,yy,True)
            if bottom is None:continue
            top=hit(support,xx+x,yy-z)
            assert top is not None,('overhang',name,xx,yy)
            d=top-bottom;samples.append(d);qs[(xx>=0)+2*(yy>=0)].append(d)
    assert len(samples)>50 and all(qs)
    height=max(samples)
    vertexSamples=[]
    if name=='herbs':
        # The grid can miss small leaf tips. Include every final reimported
        # mesh vertex and triangle centroid in the support envelope.
        for obj in os:
            obj.data.calc_loop_triangles()
            vertices=[obj.matrix_world@v.co for v in obj.data.vertices]
            probes=vertices+[(vertices[t.vertices[0]]+vertices[t.vertices[1]]+vertices[t.vertices[2]])/3 for t in obj.data.loop_triangles]
            for v in probes:
                top=hit(support,v.x+x,v.y-z)
                assert top is not None,('herb tip overhang',list(v))
                vertexSamples.append(top-v.z)
        assert vertexSamples
        height=max(height,max(vertexSamples))+.00005
    qgap=[min(height-v for v in q) for q in qs]
    move(os,(x,-z,height));world=bounds(points(os))
    dims=[bb[1][k]-bb[0][k] for k in range(3)]
    limits=(.12,.105,.05) if name=='herbs' else (.10,.10,.19)
    gaps={key:gap(world,other) for key,other in [('board',boardBounds),('bowl',bowlBounds),('vegetables',vegBounds),*grainBounds.items()]}
    checks={'budget':len(b)<=160*1024,'bounds':all(v<=l+1e-5 for v,l in zip(dims,limits)) and abs(bb[0][2])<=.001,'support':.940<=height<=.950 and max(qgap)<=.003,'priorClearance':min(gaps.values())>=.01,'frontClear':world[1][1]<=-.07}
    rec={'name':name,'source':{'id':id,'url':url,'page':a['url'],'license':a['license']['slug'],'sha256':sha(raw),'bytes':len(raw),'triangles':ntris},'sha256':sha(b),'bytes':len(b),'triangles':nt,'materials':len(doc['materials']),'boundsBlender':bb,'centerGame':[x,height,z],'supportSamples':len(samples),'quadrantMinGaps':qgap,'gaps':gaps,'checks':checks,'status':'GEOMETRY_CANDIDATE_PASS' if all(checks.values()) else 'GEOMETRY_HOLD'}
    if name=='herbs':
        rec['supportVertexCentroidSamples']=len(vertexSamples)
        rec['minimumSampledClearance']=height-max(max(samples),max(vertexSamples))
        rec['checks']['tipClearance']=rec['minimumSampledClearance']>=0
        rec['status']='GEOMETRY_CANDIDATE_PASS' if all(rec['checks'].values()) else 'GEOMETRY_HOLD'
    report['variants'].append(rec);boundsBy[name]=world;pathsBy[name]=(out,(x,-z,height));remove(os)
report['dairyHerbGap']={name:gap(boundsBy[name],boundsBy['herbs']) for name in ['milk','cream']}
def render(label,keys,grain=None,vegetables=False):
    os=[]
    if grain:
        path,y=grainPaths[grain];objs=load(path);move(objs,(-.17,-.16,y));os+=objs
    if vegetables:
        objs=load(vegpath);move(objs,(-.17,.269,.9443504810333252));os+=objs
    for key in keys:
        path,delta=pathsBy[key];objs=load(path);move(objs,delta);os+=objs
    cam.location=(.76,1.25,1.85);cam.rotation_euler=(Vector((0,0,.99))-cam.location).to_track_quat('-Z','Y').to_euler()
    render=OUT/(label+'.png');sc.render.filepath=str(render);bpy.ops.render.render(write_still=True)
    remove(os);return {'sha256':sha(render.read_bytes()),'bytes':render.stat().st_size}
report['renders']={'festival-pie':render('festival-pie',['milk','herbs'],'flour'),'herb-noodles':render('herb-noodles',['cream','herbs'],'spaghetti'),'herb-soup':render('herb-soup',['herbs'],vegetables=True),'gratin':render('gratin',['cream'],vegetables=True)}
report['status']='GEOMETRY_CANDIDATE_PASS' if all(v['status']=='GEOMETRY_CANDIDATE_PASS' for v in report['variants']) and min(report['dairyHerbGap'].values())>=.01 else 'GEOMETRY_HOLD'
report['limitations']='Static category props, no simulated cutting, pouring or mixing. Runtime and owner art acceptance pending.'
(OUT/'report.json').write_text(json.dumps(report,indent=2));print('KPROP04B2_AUTHORING '+json.dumps(report),flush=True)
