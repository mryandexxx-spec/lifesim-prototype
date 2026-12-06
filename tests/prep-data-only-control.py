"""Disposable third-SKU proof. Never merge this diagnostic workflow or script.

The exact successful combined candidate remains the source baseline. In this
checkout only, extend three data tables and stage an independently authored GLB.
The original native journey, contact predicates and animation modules stay
byte-identical. No shipping product or paid generation.
"""
from pathlib import Path
import hashlib, json, struct, shutil
from PIL import Image, ImageDraw

ROOT=Path('game')
SITE=ROOT/'site'
SKU='prep.qa.control'
TOP=struct.unpack('<f',struct.pack('<f',.9444169998168945))[0]
def f32(n):return struct.unpack('<f',struct.pack('<f',n))[0]
def digest(b):return hashlib.sha256(b).hexdigest()
def replace_once(s,a,b):
 assert s.count(a)==1,('expected single anchor',a,s.count(a))
 return s.replace(a,b,1)
def patch(path,fn):
 old=path.read_text();new=fn(old);assert new!=old,path
 path.write_text(new)
 return old,new
# Five original boxes, not re-encoded stone/dub geometry: one continuous top
# and four separate square legs. Full working plane and existing footprint;
# unobstructed space under the top. Coordinate system = instance-local meters.
positions=[];normals=[];indices=[]
def box(lo,hi):
 x,y,z=lo;X,Y,Z=hi
 faces=[
  ((1,0,0),[(X,y,z),(X,Y,z),(X,Y,Z),(X,y,Z)]),
  ((-1,0,0),[(x,y,Z),(x,Y,Z),(x,Y,z),(x,y,z)]),
  ((0,1,0),[(x,Y,Z),(X,Y,Z),(X,Y,z),(x,Y,z)]),
  ((0,-1,0),[(x,y,z),(X,y,z),(X,y,Z),(x,y,Z)]),
  ((0,0,1),[(x,y,Z),(X,y,Z),(X,Y,Z),(x,Y,Z)]),
  ((0,0,-1),[(X,y,z),(x,y,z),(x,Y,z),(X,Y,z)])]
 for normal,points in faces:
  a=len(positions);positions.extend(tuple(f32(q) for q in p) for p in points)
  normals.extend([normal]*4);indices.extend([a,a+1,a+2,a,a+2,a+3])
box((-.63,TOP-.06,-.42),(.63,TOP,.42))
for x in (-.58,.51):
 for z in (-.36,.29):
  box((x,0,z),(x+.07,TOP-.06,z+.07))
assert len(positions)==120 and len(indices)==180
mins=[min(p[i] for p in positions) for i in range(3)]
maxs=[max(p[i] for p in positions) for i in range(3)]
pbytes=b''.join(struct.pack('<3f',*p) for p in positions)
nbytes=b''.join(struct.pack('<3f',*n) for n in normals)
ibytes=struct.pack('<'+'H'*len(indices),*indices)
binary=pbytes+nbytes+ibytes
doc={'asset':{'version':'2.0','generator':'LifeSim original QA control'},
 'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'mesh':0,'name':'QA open frame'}],
 'meshes':[{'primitives':[{'attributes':{'POSITION':0,'NORMAL':1},'indices':2,'material':0}]}],
 'materials':[{'name':'QA teal','pbrMetallicRoughness':{'baseColorFactor':[.13,.53,.49,1],'metallicFactor':0,'roughnessFactor':.8}}],
 'buffers':[{'byteLength':len(binary)}],
 'bufferViews':[{'buffer':0,'byteOffset':0,'byteLength':len(pbytes),'target':34962},
 {'buffer':0,'byteOffset':len(pbytes),'byteLength':len(nbytes),'target':34962},
 {'buffer':0,'byteOffset':len(pbytes)+len(nbytes),'byteLength':len(ibytes),'target':34963}],
 'accessors':[{'bufferView':0,'componentType':5126,'count':len(positions),'type':'VEC3','min':mins,'max':maxs},
 {'bufferView':1,'componentType':5126,'count':len(normals),'type':'VEC3'},
 {'bufferView':2,'componentType':5123,'count':len(indices),'type':'SCALAR','min':[0],'max':[max(indices)]}]}
j=json.dumps(doc,separators=(',',':'),ensure_ascii=True).encode()
j+=b' '*((-len(j))%4);binary+=b'\0'*((-len(binary))%4)
raw=struct.pack('<4sII',b'glTF',2,12+8+len(j)+8+len(binary))+struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(binary),b'BIN\0')+binary
sha=digest(raw);name=SKU+'-'+sha[:8]
asset=ROOT/'assets/furniture/meshy-room-v3'/(name+'.glb')
assert not asset.exists()
asset.write_bytes(raw)
# Only for the disposable native shop selection UI; not an artistic deliverable.
thumb=asset.parent/'thumbnails'/(name+'.png')
im=Image.new('RGB',(300,225),(47,55,59));d=ImageDraw.Draw(im)
d.rectangle((55,75,245,88),fill=(43,149,137))
for x in (64,228):d.rectangle((x,88,x+9,188),fill=(43,149,137))
im.save(thumb)
spec={'sku':SKU,'prefabId':'prep','height':TOP,'rotationY':0,'orientation':'upright','mount':'floor',
 'bounds':{'min':mins,'max':maxs},'bytes':len(raw),'sha256':sha,'authoredSpace':'instance-local','boundsSpace':'scene',
 'assetFile':asset.name,'thumbnailFile':thumb.name,'thumbnailSha256':digest(thumb.read_bytes())}
pin={'meshes':1,'vertices':120,'triangles':60,'top':TOP,'bytes':len(raw),'sha256':sha}
# These are the only production-source modules whose bytes may differ from
# the already green candidate, and only the catalog/asset admission data.
frozen={p.name:digest(p.read_bytes()) for p in (ROOT/'src').iterdir() if p.is_file()}
frozen_site={p.name:digest(p.read_bytes()) for p in (SITE/'src').iterdir() if p.is_file()}
data_changes={}
def data_file(name,fn,restore):
 p=ROOT/'src'/name
 old,new=patch(p,fn)
 assert restore(new)==old,('not data-only',name)
 assert (SITE/'src'/name).read_text()==old
 shutil.copyfile(p,SITE/'src'/name)
 data_changes[name]={'before':digest(old.encode()),'after':digest(new.encode())}
entry=','+json.dumps(spec,separators=(',',':'))
anchor='].map(x=>Object.freeze(x)));'
data_file('meshy-room-v3-data.js',lambda s:replace_once(s,anchor,entry+anchor),lambda s:replace_once(s,entry+anchor,anchor))
product="  {itemId:'"+SKU+"',prefabId:'prep',price:280,name:'QA control (test only)',typeCategoryId:'type.kitchen.counters',modelKey:'"+SKU+"',description:'Original QA geometry'},\n"
anchor="  {itemId:'sink.farm',"
data_file('furniture-products.js',lambda s:replace_once(s,anchor,product+anchor),lambda s:replace_once(s,product+anchor,anchor))
asset_pin=",\n '"+sha+"':Object.freeze({assetFile:'"+asset.name+"',bytes:"+str(len(raw))+"})"
anchor="\n});\n\nexport function prepWorktopProfileForSpec"
data_file('prep-worktop-profile.mjs',lambda s:replace_once(s,anchor,asset_pin+anchor),lambda s:replace_once(s,asset_pin+anchor,anchor))
assert set(data_changes)=={'meshy-room-v3-data.js','furniture-products.js','prep-worktop-profile.mjs'}
for name,h in frozen.items():
 if name not in data_changes:assert digest((ROOT/'src'/name).read_bytes())==h,name
for name,h in frozen_site.items():
 if name not in data_changes:assert digest((SITE/'src'/name).read_bytes())==h,name
# Reuse original full measured envelope and all twelve prop selectors by
# compiling the existing stone geometry test with the new measured surface.
# No predicates or numeric bounds are changed; only the tested geometry and
# immutable source identity. The independent old catalog preflight has
# already passed before this overlay.
source=(ROOT/'tests/prep-stone-contact.test.js').read_text()
start=source.index("test('stone Q-A1 keeps")
end=source.index("test('stone work region",start)
prefix=source[:start]
prefix=replace_once(prefix,"const SKU='prep.stone',ASSET='prep.stone.q-a1-6d5ea218';","const SKU="+json.dumps(SKU)+",ASSET="+json.dumps(name)+";")
prefix=replace_once(prefix,"const SHA='6d5ea218a12e407cdc1ca0d272eb110db89d25a6313e10a86c330fa47b903e33';","const SHA="+json.dumps(sha)+";")
tail_start=source.index("test('data-only identity control",end)
tail_end=source.index("test('prep capability consumers",tail_start)
# Keep envelope, all props, existing save/price/footprint contract and
# actual registered bytes checks for all three catalog products.
generated=prefix+source[end:tail_start]+source[tail_end:]
generated+=r"""
test('third distinct mesh is admitted via data only and has actual original triangles',()=>{
 assert.equal(scene.assetSHA256,SHA);assert.equal(spec.sha256,SHA);
 assert.equal(surface.length,60);assert.equal(surface.flat().length,180);
 assert.deepEqual(bounds(surface),spec.bounds);
 assert.equal(fittedPrepProfile(SKU),PREP_WORKTOP_PROFILE);
 assert.equal(hasFittedPrep(SKU),true);
 assert.notEqual(SHA,meshyFurnitureSpec('prep.stone').sha256);
 assert.notEqual(SHA,meshyFurnitureSpec('prep.oak').sha256);
 assert.equal(prepWorktopProfileForSpec({...spec,sha256:'0'.repeat(64)}),null);
 assert.equal(prepWorktopProfileForSpec({...spec,authoredSpace:undefined}),null);
 assert.equal(prepWorktopProfileForSpec({...spec,assetFile:'wrong.glb'}),null);
 assert.equal(prepWorktopProfileForSpec({...spec,bytes:spec.bytes+1}),null);
});
"""
(ROOT/'tests/prep-control-geometry.test.js').write_text(generated)
# Extend only test fixture data. Retain the same 4 native journey cases,
# 4 rotations, actual contacts, pause/reload/cancel, normal camera, ownership
# tails and deadlines. The old seed still runs first in the original job.
setup=ROOT/'tests/prep-oak-b1-browser-setup.py'
patch(setup,lambda s:replace_once(s,"['prep.oak','prep.stone']","['prep.oak','prep.stone','"+SKU+"']"))
driver=ROOT/'tests/prep-worktop-browser.py'
def driver_data(s):
 original=s
 # New profile + route the already existing extended journey to the third SKU.
 s=replace_once(s,"PROFILES={\n","PROFILES={\n "+repr(SKU)+":"+repr(pin)+",\n")
 s=replace_once(s,"assert len(all_cases)==8 and","assert len(all_cases)==12 and")
 s=replace_once(s,"stone=sku=='prep.stone'","stone=sku in ('prep.stone','"+SKU+"')")
 s=replace_once(s,"async def floor_purchase(page):","async def floor_purchase(page,sku):")
 s=replace_once(s,"purchase=await floor_purchase(page)","purchase=await floor_purchase(page,sku)")
 s=replace_once(s,"product=page.locator('[data-item-id=\"prep.stone\"]')","product=page.locator('[data-item-id=\"'+sku+'\"]')")
 s=replace_once(s,"item['itemDefinitionId']=='prep.stone'","item['itemDefinitionId']==sku")
 s=replace_once(s,"item=purchase['item'];id=item['instanceId'];","item=purchase['item'];sku=case['sku'];id=item['instanceId'];")
 s=s.replace("ready(page,id,'prep.stone')","ready(page,id,sku)")
 s=s.replace("'fixture':id,'sku':'prep.stone'","'fixture':id,'sku':sku")
 s=s.replace("geometry(page,'prep.stone')","geometry(page,sku)")
 s=replace_once(s,"s['item']['itemDefinitionId']=='prep.stone'","s['item']['itemDefinitionId']==sku")
 s=replace_once(s,"s['model']['modelMeshes']==5","s['model']['modelMeshes']==PROFILES[sku]['meshes']")
 return s
patch(driver,driver_data)
observer=ROOT/'tests/prep-worktop-observer.mjs'
patch(observer,lambda s:replace_once(s,"const PINS=Object.freeze({\n","const PINS=Object.freeze({\n "+json.dumps(SKU)+":"+json.dumps({k:v for k,v in pin.items() if k!='top'},separators=(',',':'))+",\n"))
receipt={'sku':SKU,'source':'original procedural authoring of distinct GLB, not runtime fallback',
 'spec':spec,'profile':pin,'dataOnlyChanges':data_changes,
 'unchangedRuntimeSource':{k:v for k,v in frozen.items() if k not in data_changes},
 'unchangedSiteSource':{k:v for k,v in frozen_site.items() if k not in data_changes},
 'qualification':'same frozen native controller and actor adapter bytes, existing worktop geometry and full lifecycle predicates',
 'scope':'disposable test-only checkout; no new product/asset in release'}
Path('evidence').mkdir(exist_ok=True)
Path('evidence/control-data-only.json').write_text(json.dumps(receipt,indent=2))
shutil.copyfile(asset,Path('evidence')/asset.name)
print('PREP_THIRD_DATA_ONLY',json.dumps({'sku':SKU,'sha256':sha,'bytes':len(raw),'vertices':120,'triangles':60,'sourceChanges':list(data_changes),'frozenSourceModules':len(frozen)-3,'frozenSiteModules':len(frozen_site)-3}),flush=True)
