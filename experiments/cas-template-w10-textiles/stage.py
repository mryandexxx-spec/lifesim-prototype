"""W10 P3: original textile variants from exact R2 geometry.
Never use this overlay for a production deployment."""
import copy, hashlib, importlib.util, io, json, pathlib, struct, sys, zipfile
from PIL import Image
P=pathlib.Path
ROOT=P(__file__).resolve().parents[2]
stage=P(sys.argv[1]).resolve();out=P(sys.argv[2]).resolve();archive=P(sys.argv[3])
ID='w10_mid_sleeve_r2'
def need(ok,msg):
    if not ok: raise ValueError('W10 P2b '+msg)
def sha(b): return hashlib.sha256(b).hexdigest()
def git_blob(b): return hashlib.sha1(('blob '+str(len(b))+'\0').encode()+b).hexdigest()
def rec(b): return {'bytes':len(b),'sha256':sha(b)}
def enc(j): return json.dumps(j,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode()
def checked(b,size,digest,label):
    need(rec(b)=={'bytes':size,'sha256':digest},'exact '+label)
    return b
def patch(path,a,b,dest=None):
    s=path.read_text()
    need(s.count(a)==1,'source anchor '+str(path)+' '+a[:60])
    (dest or path).write_text(s.replace(a,b,1))
out.mkdir(parents=True,exist_ok=True)
checked(archive.read_bytes(),2323821,'40ade813c52b96bffd110eab26918da8901d1d1b0d62ab112801b9b14f80b5d5','R2 archive')
pins={
 'mid-sleeve.glb':(2426872,'c769725f1386141f928c930bac5c337ae33436c11e951202976a155c61407309'),
 'mid-sleeve-coverage.json':(372479,'48a54df8acba4a5501f9021de47ebf89b778daee870e1fe4e6b82190dc046a76'),
 'geometry.json':(964858,'59c0ec66c66d271942be0aad74fa6acbbd8e01cc69cbfd1f92b2371afc01ec40'),
 'render.json':(45804,'508aa2376b9b8db29a2a08ad7b5dc1b1ce337ac7c48e8f412d76383dec100fdf')
}
with zipfile.ZipFile(archive) as z:
    need(set(z.namelist())==set(pins) and len(z.namelist())==4,'R2 member inventory')
    need(z.testzip() is None,'R2 CRC')
    payload={name:checked(z.read(name),*pin,name) for name,pin in pins.items()}
geometry=json.loads(payload['geometry.json']);mask=json.loads(payload['mid-sleeve-coverage.json']);render=json.loads(payload['render.json'])
need(geometry['variant']['triangles']==1944 and geometry['variant']['vertices']==1120,'qualified R2 topology')
need(geometry['coverage']['restored']==212 and geometry['coverage']['newHidden']==3650 and geometry['coverage']['addedHidden']==0,'qualified R2 coverage')
need(len(geometry['coverage']['nodes'])==27 and len(render['records'])==120,'qualified R2 sample inventory')
need(mask['asset']==ID and mask['sex']=='male' and mask['coveragePolicy']=='template-inherited-upper-v1' and mask['axes']==[0,0,0],'qualified mask identity')
mp=stage/'wardrobe-items.json';old_raw=mp.read_bytes();old=json.loads(old_raw)
need(old['schema']==1 and len(old['sources'])==20 and ID not in old['sources'],'stock W09 descriptor')
need(old['families']['male']['body']['sha256']==mask['bodySourceSHA256'],'canonical body identity')
need([(x['upper'],x['lower']) for x in old['holds']]==[('female_casualsuit02','female_sportsuit01'),('female_top_plum01','female_sportsuit01'),('female_top_stripe01','female_sportsuit01')],'frozen holds')
parent=old['sources']['male_sweater01'];short=old['sources']['male_crewneck01']
need(parent['garment']['sha256']=='b6deaf302ea8f3570cd1ada466fff6ed51acd0c9ef60f9f9e888253323111e9a','exact parent')
need(short['garment']['sha256']=='514c53c3aa2276ff099cabc2f9aec2c78baae2c9f2ec8fa750e44b2ced96b15c','exact short control')
COMP={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
CTYPE={5120:'b',5121:'B',5122:'h',5123:'H',5125:'I',5126:'f'}
def unpack(raw):
    need(len(raw)>=28 and struct.unpack_from('<III',raw)==(0x46546c67,2,len(raw)),'GLB header')
    n,kind=struct.unpack_from('<II',raw,12);need(kind==0x4e4f534a and n%4==0,'JSON chunk')
    j=json.loads(raw[20:20+n]);size,kind=struct.unpack_from('<II',raw,20+n)
    need(kind==0x004e4942 and size%4==0 and 28+n+size==len(raw),'BIN chunk')
    need(len(j['buffers'])==1 and j['buffers'][0]['byteLength']<=size and not j['buffers'][0].get('uri'),'single embedded buffer')
    return j,raw[28+n:]
def pack(j,b):
    b=b+b'\0'*((-len(b))%4);j['buffers'][0]['byteLength']=len(b)
    raw=enc(j);raw+=b' '*((-len(raw))%4)
    return struct.pack('<IIIII',0x46546c67,2,28+len(raw)+len(b),len(raw),0x4e4f534a)+raw+struct.pack('<II',len(b),0x004e4942)+b
def raw_accessor(g,i):
    j,b=g;a=j['accessors'][i];v=j['bufferViews'][a['bufferView']]
    need(a['type'] in COMP and a['componentType'] in CTYPE and not a.get('sparse') and not v.get('byteStride') and v.get('buffer',0)==0,'dense authored accessor')
    stride=COMP[a['type']]*struct.calcsize('<'+CTYPE[a['componentType']])
    off=v.get('byteOffset',0)+a.get('byteOffset',0);size=a['count']*stride
    need(off>=v.get('byteOffset',0) and off+size<=v.get('byteOffset',0)+v['byteLength'] and off+size<=len(b),'accessor range')
    return b[off:off+size],stride
def values(g,i):
    a=g[0]['accessors'][i];b,stride=raw_accessor(g,i)
    return struct.unpack('<'+CTYPE[a['componentType']]*(COMP[a['type']]*a['count']),b)
def srgb_linear(n):
    v=n/255
    return v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4

# Original repeating textiles, not external images or logos. The existing
# material-only GLB transport is reused; no edits to geometry/accessor bytes.
DESIGNS=[
 ('male_mid_sleeve_navy01','Свитер три четверти — синий','solid',(33,48,74),(33,48,74)),
 ('male_mid_sleeve_cream01','Свитер три четверти — светлый','knit',(211,199,176),(186,172,148)),
 ('male_mid_sleeve_burgundy01','Свитер три четверти — орнамент','ornament',(108,43,57),(193,150,119))
]
def textile(style,a,b):
    im=Image.new('RGB',(256,256));pixels=im.load()
    for y in range(256):
        for x in range(256):
            c=a
            weave=((x%4==0)+(y%4==0))*2-2
            if style=='knit':
                # Staggered woven chevrons, visible at more than one mip level.
                phase=x%16;row=(y+(8 if (x//16)%2 else 0))%16
                ridge=abs(phase-7)
                if abs(row-ridge-3)<=1 or phase in (0,15):c=b
                weave+=3 if (x+2*(y//4))%8<3 else -2
            elif style=='ornament':
                # Small repeated geometric jacquard diamonds with an inner
                # border; original palette and motif, no borrowed graphics.
                dx=abs(x%64-31.5);dy=abs(y%64-31.5);dist=dx+dy
                if 20<=dist<=24 or dist<=5:c=b
                elif 12<=dist<=15:c=tuple((2*v+w)//3 for v,w in zip(a,b))
            else:need(False,'unknown textile')
            pixels[x,y]=tuple(max(0,min(255,v+weave)) for v in c)
    buf=io.BytesIO();im.save(buf,format='PNG',optimize=False,compress_level=9)
    return buf.getvalue()
def material(raw,id,style,a,b):
    j,blob=unpack(raw);orig=copy.deepcopy(j)
    p=j['meshes'][0]['primitives'][0]
    need(len(j['meshes'])==1 and len(j['meshes'][0]['primitives'])==1,'one garment primitive')
    need(len(j['materials'])==1 and p['material']==0,'one authored garment material')
    m={'name':'LifeSim.W10.'+id,'doubleSided':True,'alphaMode':'OPAQUE',
       'pbrMetallicRoughness':{'baseColorFactor':[srgb_linear(v) for v in a]+[1],'metallicFactor':0,'roughnessFactor':.91}}
    if style!='solid':
        need('TEXCOORD_0' in p['attributes'],'qualified texture coordinates')
        image=textile(style,a,b)
        pad=(-len(blob))%4;blob+=b'\0'*pad
        view=len(j['bufferViews']);j['bufferViews'].append({'buffer':0,'byteOffset':len(blob),'byteLength':len(image)})
        blob+=image
        j.setdefault('images',[]);j.setdefault('samplers',[]);j.setdefault('textures',[])
        image_id=len(j['images']);j['images'].append({'bufferView':view,'mimeType':'image/png'})
        sampler=len(j['samplers']);j['samplers'].append({'magFilter':9729,'minFilter':9987,'wrapS':10497,'wrapT':10497})
        texture=len(j['textures']);j['textures'].append({'source':image_id,'sampler':sampler})
        m['pbrMetallicRoughness']['baseColorFactor']=[1,1,1,1]
        m['pbrMetallicRoughness']['baseColorTexture']={'index':texture,'texCoord':0}
    j['materials']=[m]
    j['meshes'][0]['name']=id
    result=pack(j,blob);new,bb=unpack(result);old,ob=unpack(raw)
    need(bb[:len(ob)]==ob,'immutable preexisting buffer bytes')
    need(new['meshes'][0]['name']==id,'stable garment identity')
    new_mesh=copy.deepcopy(new['meshes']);new_mesh[0]['name']=old['meshes'][0]['name']
    need(new_mesh==old['meshes'],'unchanged mesh geometry and primitive layout')
    keys={'materials','bufferViews','buffers','images','samplers','textures','meshes'}
    need({k:v for k,v in new.items() if k not in keys}=={k:v for k,v in old.items() if k not in keys},'material-only metadata delta')
    need(new['bufferViews'][:len(old['bufferViews'])]==old['bufferViews'],'immutable original accessor views')
    need(len(result)<=4_500_000,'per-item decoded budget')
    return result



master=payload['mid-sleeve.glb'];master_glb=unpack(master)
need(master_glb[0]['meshes'][0]['name']==ID,'R2 master name')
need(len(master_glb[0]['accessors'])==59,'R2 accessor inventory')
need(master_glb[0]['accessors'][master_glb[0]['meshes'][0]['primitives'][0]['indices']]['count']==5832,'R2 triangle count')
files={};entries={};reports={}
# Keep exact R2 master as diagnostic comparison only; release candidates are
# the three variants, not the rejected R1 or the diagnostic R2 alias.
for id,label,style,a,b in [(ID,'Контроль R2',None,None,None)]+DESIGNS:
    raw=master if style is None else material(master,id,style,a,b)
    model=unpack(raw)
    need(model[0]['accessors']==master_glb[0]['accessors'],'exact accessor metadata '+id)
    need(model[0]['skins']==master_glb[0]['skins'] and model[0]['nodes']==master_glb[0]['nodes'],'exact rig '+id)
    for i in range(len(master_glb[0]['accessors'])):
        need(raw_accessor(model,i)==raw_accessor(master_glb,i),'exact source accessor '+id+' '+str(i))
    cov=payload['mid-sleeve-coverage.json'] if style is None else enc({**mask,'asset':id})

    # First attempt already manufactured these exact bytes; no new designs or
    # tolerated drift in the retry. Independently read failed-run artifact pins.
    frozen={
      'male_mid_sleeve_navy01':('96b1312a68732fead20b67a92ae8c5040d885dc6dabef3b1f7caf0f7b2278b1c','30dce9d199bd551b691f2e8d8554028507810e55f3f7cbb8011fee833b19c863'),
      'male_mid_sleeve_cream01':('ae61778b60d8c0e50aae16d06995a1dc9fc2c5894fcc63be58997c51fa9ea646','ca4385dfe28a20efc367aa6e5e5ca5fc21df862016e16b94e0c3a360c66f4104'),
      'male_mid_sleeve_burgundy01':('f5eec287759640adba120ce5452e35b7e1d64c48fd6332743ea512a8fb33242e','042fe20bf39664ec028a8c5abd3109c7e199d127d8eb83b722b6a455d8005698')
    }
    if style is not None:need((sha(raw),sha(cov))==frozen[id],'exact previously manufactured textile '+id)
    c=json.loads(cov)
    need({k:v for k,v in c.items() if k!='asset'}=={k:v for k,v in mask.items() if k!='asset'},'exact R2 coverage '+id)
    gp='i2/'+id+'-garment.glb';cp='i2/'+id+'-coverage.json'
    for name,value in [(gp,raw),(cp,cov)]:
        target=stage/name;need(not target.exists(),'never overwrite '+name);target.write_bytes(value);files[name]=rec(value)
    if style is not None:
        dest=out/'models';dest.mkdir(exist_ok=True)
        (dest/P(gp).name).write_bytes(raw);(dest/P(cp).name).write_bytes(cov)
    entry={'sex':'male','bodyFamily':parent['bodyFamily'],'interface':parent['interface'],'partition':{'kind':'whole-slot-v1','slot':'upper'},'coveragePolicy':'template-inherited-upper-v1','templateSource':'male_sweater01','garment':{'path':gp,**files[gp]},'coverage':{'path':cp,**files[cp]},'parts':{'upper':{'label':label,'triangles':1944}}}
    entries[id]=entry;reports[id]={'style':style,'palette':[a,b],'model':files[gp],'coverage':files[cp],'exactAccessorBytes':59,'geometryEdits':0,'hidden':3650,'addedHidden':0}
need(len({r['model']['sha256'] for r in reports.values()})==4,'distinct material payloads')
need(sum(v['bytes'] for k,v in files.items() if ID not in k)<=18_000_000,'bounded candidate payload')
catalog=ROOT/'src/cas-wardrobe-catalog.mjs'
need(git_blob(catalog.read_bytes())=='93041b20d44f76807e3c0b3b05484be6f55ac3c5','exact stock catalog')
patch(catalog,'\n },\n holds:',',\n'+',\n'.join('  '+id+':'+enc(entry).decode() for id,entry in entries.items())+'\n },\n holds:')
spec=importlib.util.spec_from_file_location('w10_items',ROOT/'scripts/cas-wardrobe-items.py')
items=importlib.util.module_from_spec(spec);spec.loader.exec_module(items)
files.update(items.build(stage));new=json.loads(mp.read_bytes())
need(set(new['sources'])==set(old['sources'])|set(entries),'only four diagnostic sources')
need(all(new['sources'][k]==v for k,v in old['sources'].items()),'all previous descriptors exactly preserved')
need(all(new[k]==v for k,v in old.items() if k!='sources'),'families, compiler, holds, aliases and footwear unchanged')
expected=[]
for h,restored in zip(parent['items']['upper']['hiddenTriangleIds'],geometry['coverage']['restoredIds']):
    need(set(restored)<=set(h),'R2 restored triangle envelope')
    expected.append([t for t in h if t not in set(restored)])
need(sum(map(len,expected))==3650,'exact frozen R2 mask')
for id in entries:
    item=new['sources'][id]['items']['upper']
    need(item['triangleIds']==list(range(1944)) and item['hiddenTriangleIds']==expected,'exact R2 item '+id)
need(all(set(s)<=set(m)<=set(l) for s,m,l in zip(short['items']['upper']['hiddenTriangleIds'],expected,parent['items']['upper']['hiddenTriangleIds'])),'no hidden skin outside parent envelope')
(out/'manufacture.json').write_bytes(enc({'schema':1,'scope':'diagnostic material-only batch','master':rec(master),'baseDescriptor':rec(old_raw),'candidateDescriptor':rec(mp.read_bytes()),'entries':entries,'reports':reports,'releaseCandidates':[x[0] for x in DESIGNS],'priorSourcesUnchanged':True,'holdsUnchanged':True}))
print('W10_TEXTILES_MANUFACTURE_PASS',json.dumps({'candidates':3,'sourceAccessorsPerCandidate':59,'geometryEdits':0,'addedHidden':0,'descriptor':rec(mp.read_bytes())},separators=(',',':')),flush=True)
