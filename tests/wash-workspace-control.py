"""Original disposable physical-workspace GLB, never retail art.
Run only after the unchanged source-catalog preflight and QA site assembly.
The three permitted source changes are append-only data. Controller bytes
and the rest of the staged runtime must stay frozen.
"""
from pathlib import Path as P
import hashlib,json,struct,shutil
from PIL import Image,ImageDraw
root=P('game');site=root/'site';sku='sink.qa.control'
digest=lambda b:hashlib.sha256(b).hexdigest()
f32=lambda x:struct.unpack('<f',struct.pack('<f',x))[0]
positions=[];normals=[];colors=[];indices=[]
def box(lo,hi,color):
 x,y,z=lo;X,Y,Z=hi
 faces=[
  ((1,0,0),[(X,y,z),(X,Y,z),(X,Y,Z),(X,y,Z)]),
  ((-1,0,0),[(x,y,Z),(x,Y,Z),(x,Y,z),(x,y,z)]),
  ((0,1,0),[(x,Y,Z),(X,Y,Z),(X,Y,z),(x,Y,z)]),
  ((0,-1,0),[(x,y,z),(X,y,z),(X,y,Z),(x,y,Z)]),
  ((0,0,1),[(x,y,Z),(X,y,Z),(X,Y,Z),(x,Y,Z)]),
  ((0,0,-1),[(X,y,z),(x,y,z),(x,Y,z),(X,Y,z)])]
 for normal,pts in faces:
  a=len(positions);positions.extend(tuple(f32(q) for q in p) for p in pts)
  normals.extend([normal]*4);colors.extend([color]*4)
  indices.extend([a,a+1,a+2,a,a+2,a+3])
wood=(.27,.18,.11);rim=(.82,.81,.76);bowl=(.69,.75,.77);metal=(.38,.43,.45)
# Canonical lower toe clearance and actual recessed basin. The 1.0625m
# side surfaces support the four existing 250mm-diameter dirty plate stacks.
box((-.54,0,-.30),(.54,.76,.37),wood)
box((-.58,.76,-.42),(-.22,1.0625,.42),rim)
box((.22,.76,-.42),(.58,1.0625,.42),rim)
box((-.22,.76,-.42),(.22,.86,.42),bowl)
box((-.22,.86,-.42),(.22,1.0625,-.33),rim)
box((-.22,.86,.27),(.22,1.0625,.42),rim)
box((-.025,1.0625,.30),(.025,1.38,.35),metal)
box((-.025,1.33,.10),(.025,1.38,.35),metal)
mins=[min(p[i] for p in positions) for i in range(3)]
maxs=[max(p[i] for p in positions) for i in range(3)]
buffers=[b''.join(struct.pack('<3f',*p) for p in xs) for xs in (positions,normals,colors)]
buffers.append(struct.pack('<'+'H'*len(indices),*indices))
views=[];off=0
for i,b in enumerate(buffers):
 views.append({'buffer':0,'byteOffset':off,'byteLength':len(b),'target':34963 if i==3 else 34962});off+=len(b)
binary=b''.join(buffers)
doc={'asset':{'version':'2.0','generator':'LifeSim original wash workspace QA'},
 'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'mesh':0,'name':'QA recessed sink'}],
 'meshes':[{'primitives':[{'attributes':{'POSITION':0,'NORMAL':1,'COLOR_0':2},'indices':3,'material':0}]}],
 'materials':[{'name':'QA vertex colors','pbrMetallicRoughness':{'baseColorFactor':[1,1,1,1],'metallicFactor':0,'roughnessFactor':.8}}],
 'buffers':[{'byteLength':len(binary)}],'bufferViews':views,
 'accessors':[{'bufferView':0,'componentType':5126,'count':len(positions),'type':'VEC3','min':mins,'max':maxs},
 {'bufferView':1,'componentType':5126,'count':len(normals),'type':'VEC3'},
 {'bufferView':2,'componentType':5126,'count':len(colors),'type':'VEC3'},
 {'bufferView':3,'componentType':5123,'count':len(indices),'type':'SCALAR','min':[0],'max':[max(indices)]}]}
j=json.dumps(doc,separators=(',',':'),ensure_ascii=True).encode()
j+=b' '*((-len(j))%4);binary+=b'\0'*((-len(binary))%4)
raw=struct.pack('<4sII',b'glTF',2,12+8+len(j)+8+len(binary))+struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(binary),b'BIN\0')+binary
sha=digest(raw);name=sku+'-'+sha[:8]
asset=root/'assets/furniture/meshy-room-v3'/(name+'.glb')
assert not asset.exists();asset.write_bytes(raw)
thumb=asset.parent/'thumbnails'/(name+'.png')
im=Image.new('RGB',(300,225),(47,55,59));d=ImageDraw.Draw(im)
d.rectangle((45,92,255,190),fill=(135,106,82));d.rectangle((38,77,262,95),fill=(220,219,210))
d.rectangle((113,77,187,94),fill=(73,105,117));d.line((150,77,150,44,174,44),fill=(194,199,200),width=8)
im.save(thumb)
spec={'sku':sku,'prefabId':'sink','height':maxs[1],'rotationY':0,'orientation':'upright','mount':'floor',
 'bounds':{'min':mins,'max':maxs},'bytes':len(raw),'sha256':sha,'authoredSpace':'instance-local','boundsSpace':'scene',
 'assetFile':asset.name,'thumbnailFile':thumb.name,'thumbnailSha256':digest(thumb.read_bytes())}
frozen={p.name:digest(p.read_bytes()) for p in (root/'src').iterdir() if p.is_file()}
frozen_site={p.name:digest(p.read_bytes()) for p in (site/'src').iterdir() if p.is_file()}
changes={}
def append_data(name,anchor,insertion):
 p=root/'src'/name;old=p.read_text();assert old.count(anchor)==1,(name,anchor)
 new=old.replace(anchor,insertion+anchor,1)
 assert new.replace(insertion+anchor,anchor,1)==old
 assert (site/'src'/name).read_text()==old
 p.write_text(new);shutil.copyfile(p,site/'src'/name)
 changes[name]={'before':digest(old.encode()),'after':digest(new.encode())}
append_data('meshy-room-v3-data.js','].map(x=>Object.freeze(x)));',','+json.dumps(spec,separators=(',',':')))
append_data('furniture-products.js',"  {itemId:'sink.farm',","  {itemId:'"+sku+"',prefabId:'sink',price:250,name:'QA sink (test only)',typeCategoryId:'type.kitchen.sinks',modelKey:'"+sku+"',description:'Original QA recessed basin'},\n")
# Pin only the generated exact asset. Registry has no shipping admissions.
p=root/'src/wash-workspace.mjs';old=p.read_text();anchor='export const WASH_ASSETS=Object.freeze({});'
assert old.count(anchor)==1
new=old.replace(anchor,'export const WASH_ASSETS=Object.freeze('+json.dumps({sha:{'assetFile':asset.name,'bytes':len(raw)}},separators=(',',':'))+');')
assert (site/'src'/p.name).read_text()==old;p.write_text(new);shutil.copyfile(p,site/'src'/p.name)
changes[p.name]={'before':digest(old.encode()),'after':digest(new.encode())}
assert set(changes)=={'meshy-room-v3-data.js','furniture-products.js','wash-workspace.mjs'}
for name,h in frozen.items():
 if name not in changes:assert digest((root/'src'/name).read_bytes())==h,name
for name,h in frozen_site.items():
 if name not in changes:assert digest((site/'src'/name).read_bytes())==h,name
evidence=P('evidence');evidence.mkdir(exist_ok=True)
receipt={'sku':sku,'spec':spec,'vertices':len(positions),'triangles':len(indices)//3,'dataChanges':changes,
 'frozenSourceModules':len(frozen)-3,'frozenSiteModules':len(frozen_site)-3,'scope':'disposable original technical control only'}
(evidence/'wash-control-data.json').write_text(json.dumps(receipt,indent=2))
shutil.copyfile(asset,evidence/asset.name)
print('WASH_CONTROL_DATA_ONLY',json.dumps(receipt),flush=True)
