"""Data-only admission of distinct source-derived farm candidate, not retail release.
Run only after the unchanged source-catalog preflight and QA site assembly.
The three permitted source changes are append-only data. Controller bytes
and the rest of the staged runtime must stay frozen.
"""
from pathlib import Path as P
import hashlib,json,struct,shutil
from PIL import Image,ImageDraw
root=P('game');site=root/'site';sku='sink.qa.farm.q-a1'
digest=lambda b:hashlib.sha256(b).hexdigest()
# The renderer sees the already statically verified immutable derived GLB.
# Do not export the private source/recipe or modify any controller.
source=root/'tests/fixtures/sink.farm.q-a1-72ded944.glb'
raw=source.read_bytes()
sha=digest(raw);assert sha=='72ded944669c15f70a64624b0820805766f4a0e83f08fe03e9660d426478aae8' and len(raw)==35132
header=struct.unpack_from('<4sII',raw,0)
assert header==(b'glTF',2,len(raw))
n,kind=struct.unpack_from('<I4s',raw,12);assert kind==b'JSON'
doc=json.loads(raw[20:20+n])
assert len(doc['nodes'])==1 and len(doc['meshes'][0]['primitives'])==5 and len(doc['materials'])==5
assert not any(k in doc for k in ('textures','images','animations','skins'))
access=[doc['accessors'][p['attributes']['POSITION']] for p in doc['meshes'][0]['primitives']]
vertices=sum(a['count'] for a in access);triangles=vertices//3
assert vertices==1332 and triangles==444
mins=[min(a['min'][k] for a in access) for k in range(3)]
maxs=[max(a['max'][k] for a in access) for k in range(3)]
name='sink.farm.q-a1-72ded944'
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
append_data('furniture-products.js',"  {itemId:'sink.farm',","  {itemId:'"+sku+"',prefabId:'sink',price:250,name:'Farm Q-A1 (QA only)',typeCategoryId:'type.kitchen.sinks',modelKey:'"+sku+"',description:'Source-derived Q-A1 recessed basin'},\n")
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
receipt={'sku':sku,'spec':spec,'vertices':vertices,'triangles':triangles,'dataChanges':changes,
 'frozenSourceModules':len(frozen)-3,'frozenSiteModules':len(frozen_site)-3,'scope':'distinct source-derived candidate, ART pending'}
(evidence/'wash-control-data.json').write_text(json.dumps(receipt,indent=2))
shutil.copyfile(asset,evidence/asset.name)
shutil.copyfile(root/'tests/fixtures/sink.farm.q-a1-NOTICE.txt',evidence/'NOTICE.txt')
print('WASH_CONTROL_DATA_ONLY',json.dumps(receipt),flush=True)
