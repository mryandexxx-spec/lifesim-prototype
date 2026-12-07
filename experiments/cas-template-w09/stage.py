#!/usr/bin/env python3
"""W09 lower-only material derivatives on immutable source geometry.
Diagnostic patch in disposable CI checkout; no product publication."""
import copy, hashlib, importlib.util, io, json, pathlib, struct, sys, math
from PIL import Image
P=pathlib.Path
ROOT=P(__file__).resolve().parents[2]
stage=P(sys.argv[1]).resolve();out=P(sys.argv[2]).resolve();out.mkdir(parents=True,exist_ok=True)
def need(ok,why):
    if not ok: raise ValueError('W09 '+why)
def sha(raw): return hashlib.sha256(raw).hexdigest()
def rec(raw): return {'bytes':len(raw),'sha256':sha(raw)}
def enc(v): return json.dumps(v,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode()
def checked(raw,pin):
    need(rec(raw)=={k:pin[k] for k in ('bytes','sha256')},'pinned source bytes')
    return raw
PINS={
 'male_casualsuit02':{'bytes':3236236,'sha256':'886282b3d53bdad5eb781e6ca59148f5a37c6fbf41977b44bed06120fb52fdcf','upper':2408,'lower':1712},
 'male_elegantsuit01':{'bytes':6336052,'sha256':'a5f4840fd8cc2e251826a3f28a3bb0c316eac0e9a010cf14877512c88250f18f','upper':12330,'lower':2626},
 'female_casualsuit02':{'bytes':3678512,'sha256':'c1d8af4ae7b06a0ce0e8cb338733aa955d9f0fd118f48ba9eedc15aa0213cfb8','upper':2524,'lower':2964},
 'female_sportsuit01':{'bytes':2164204,'sha256':'eff0b093a1e5fae594320234fd6db5aeb292c3ec88747d60a0bb4d08824f0271','upper':1724,'lower':1712}
}
DESIGNS=[
 ('male_jeans_indigo01','male_casualsuit02','Джинсы индиго','knit',(44,62,86),(44,62,86)),
 ('male_trousers_sand01','male_elegantsuit01','Песочные брюки','solid',(149,133,109),(149,133,109)),
 ('female_shorts_olive01','female_casualsuit02','Оливковые шорты','solid',(101,117,78),(101,117,78)),
 ('female_sport_navy01','female_sportsuit01','Синие спортбрюки','solid',(43,63,92),(43,63,92))
]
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
def compact_lower(raw,source,id):
    # Same compact lower-only export contract as W06 R3.1:
    # stable selected triangle order, deterministic source-vertex remap, exact
    # bytes of all retained attributes/targets/binds, no modelling edits.
    g=unpack(raw);orig,bin0=g;mesh=orig['meshes'][0];p=mesh['primitives'][0];skin=orig['skins'][0]
    need(len(orig['meshes'])==1 and len(mesh['primitives'])==1 and len(orig['skins'])==1 and not orig.get('animations'),'single garment, no animated accessor references')
    need(not orig.get('extensionsRequired') and not p.get('extensions'),'no required/primitive extensions')
    need(len(p['targets'])==26 and len(mesh['extras']['targetNames'])==26 and len(skin['joints'])==104,'canonical source rig/morph grid')
    idx=values(g,p['indices']);upper=source['items']['upper']['triangleIds'];lower=source['items']['lower']['triangleIds']
    need(upper==sorted(set(upper)) and lower==sorted(set(lower)) and set(upper).isdisjoint(lower) and sorted(upper+lower)==list(range(len(idx)//3)),'complete immutable W04 partition')
    selected=[idx[3*t+k] for t in lower for k in range(3)]
    vertices=sorted(set(selected));upper_vertices={idx[3*t+k] for t in upper for k in range(3)}
    need(set(vertices).isdisjoint(upper_vertices) and len(vertices)>0,'upper/lower disjoint source vertices')
    count=orig['accessors'][p['attributes']['POSITION']]['count'];need(all(0<=v<count for v in vertices),'source vertex range')
    remap={v:i for i,v in enumerate(vertices)}
    j=copy.deepcopy(orig);j['bufferViews']=[];j['accessors']=[];j['images']=[];j['textures']=[];j['samplers']=[]
    # Original geometry and UVs are retained; old full-outfit material/texture
    # is intentionally removed before applying an original W07-style material.
    j['materials']=[{'name':'LifeSim.W09.base','doubleSided':True,'alphaMode':'OPAQUE','pbrMetallicRoughness':{'baseColorFactor':[.3,.3,.3,1],'metallicFactor':0,'roughnessFactor':.91}}]
    new_mesh=j['meshes'][0];new_mesh['name']=id;np=new_mesh['primitives'][0];np['material']=0
    data=bytearray();witness=[]
    def add(payload,meta,n,label,source_bytes=None):
        data.extend(b'\0'*((-len(data))%4));off=len(data);data.extend(payload)
        v=len(j['bufferViews']);j['bufferViews'].append({'buffer':0,'byteOffset':off,'byteLength':len(payload)})
        row={k:copy.deepcopy(vv) for k,vv in meta.items() if k not in ('bufferView','byteOffset','count','min','max','sparse')}
        row.update(bufferView=v,count=n)
        if 'min' in meta or 'max' in meta:
            k=COMP[row['type']];nums=struct.unpack('<'+CTYPE[row['componentType']]*(n*k),payload)
            need(all(math.isfinite(x) for x in nums),'finite accessor bounds')
            if 'min' in meta:row['min']=[min(nums[i::k]) for i in range(k)]
            if 'max' in meta:row['max']=[max(nums[i::k]) for i in range(k)]
        i=len(j['accessors']);j['accessors'].append(row)
        witness.append((label,i,sha(payload),source_bytes));return i
    def subset(i,label):
        a=orig['accessors'][i];raw,stride=raw_accessor(g,i);need(a['count']==count,'vertex accessor count '+label)
        result=b''.join(raw[v*stride:(v+1)*stride] for v in vertices)
        return add(result,a,len(vertices),label,sha(result))
    for k,i in p['attributes'].items():np['attributes'][k]=subset(i,k)
    for k,t in enumerate(p['targets']):
        for name,i in t.items():np['targets'][k][name]=subset(i,mesh['extras']['targetNames'][k]+':'+name)
    indices=tuple(remap[v] for v in selected)
    np['indices']=add(struct.pack('<'+'I'*len(indices),*indices),{'type':'SCALAR','componentType':5125,'min':[0],'max':[0]},len(indices),'indices')
    ib=skin['inverseBindMatrices'];raw_ib,_=raw_accessor(g,ib)
    j['skins'][0]['inverseBindMatrices']=add(raw_ib,orig['accessors'][ib],orig['accessors'][ib]['count'],'inverseBindMatrices',sha(raw_ib))
    result=pack(j,bytes(data));check=unpack(result);cj=check[0];cp=cj['meshes'][0]['primitives'][0]
    need(cj['nodes']==orig['nodes'] and cj['skins'][0]['joints']==skin['joints'] and cj['meshes'][0]['extras']==mesh['extras'],'exact source rig and target identities')
    need(tuple(vertices[v] for v in values(check,cp['indices']))==tuple(selected),'exact original lower triangle sequence')
    need(raw_accessor(check,cj['skins'][0]['inverseBindMatrices'])[0]==raw_ib,'exact inverse binds')
    for label,i,d,w in witness:
        need(sha(raw_accessor(check,i)[0])==d and (w is None or d==w),'exact retained accessor '+label)
    return result,{'sourceUpperTriangles':len(upper),'sourceLowerTriangles':len(lower),'retainedVertices':len(vertices),'accessorReceipts':len(witness),'sourceLowerTriangleIdsSHA256':sha(enc(lower)),'sourceVertexMapSHA256':sha(enc(vertices)),'exactAllRetainedAccessorBytes':True,'geometryEdits':0}
def srgb_linear(n):
    v=n/255
    return v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4
def textile(style,a,b):
    # Original procedural textile graphics; no third-party art or brand.
    im=Image.new('RGB',(256,256));pixels=im.load()
    for y in range(256):
        for x in range(256):
            c=a
            if style=='stripe': c=b if (y%64)<25 else a
            if style=='grid': c=b if (x%64)<4 or (y%64)<4 else a
            weave=((x%4==0)+(y%4==0))*2-2
            if style=='knit': weave+=4 if (x+2*(y//4))%8<3 else -2
            pixels[x,y]=tuple(max(0,min(255,v+weave)) for v in c)
    buf=io.BytesIO();im.save(buf,format='PNG',optimize=False,compress_level=9)
    return buf.getvalue()
def material(raw,id,style,a,b):
    j,blob=unpack(raw);orig=copy.deepcopy(j)
    p=j['meshes'][0]['primitives'][0]
    need(len(j['meshes'])==1 and len(j['meshes'][0]['primitives'])==1,'one garment primitive')
    need(len(j['materials'])==1 and p['material']==0,'one authored garment material')
    m={'name':'LifeSim.W09.'+id,'doubleSided':True,'alphaMode':'OPAQUE',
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
    result=pack(j,blob);new,bb=unpack(result);old,ob=unpack(raw)
    need(bb[:len(ob)]==ob,'immutable preexisting buffer bytes')
    keys={'materials','bufferViews','buffers','images','samplers','textures'}
    need({k:v for k,v in new.items() if k not in keys}=={k:v for k,v in old.items() if k not in keys},'material-only metadata delta')
    need(new['bufferViews'][:len(old['bufferViews'])]==old['bufferViews'],'immutable original accessor views')
    need(len(result)<=4_500_000,'per-item decoded budget')
    return result


# Validate exact adapter anchors before writing any new garment bytes.
def copy_replace(src,dst,replacements):
    s=src.read_text()
    for a,b in replacements:
        need(s.count(a)==1,'test reuse anchor '+a)
        s=s.replace(a,b,1)
    dst.write_text(s)
copy_replace(ROOT/'tests/cas-studio-production-browser.mjs',ROOT/'tests/cas-w09-native.generated.mjs',[
 ("from './cas-studio-wardrobe-cases.mjs'","from '../experiments/cas-template-w09/cases.generated.mjs'"),
 ("      await page.locator('#studio-field-upper').selectOption(wardrobe.upper);","      const faultSlot=wardrobe.failureSource===wardrobe.lower?'lower':'upper';\n      await page.locator('#studio-field-'+faultSlot).selectOption(wardrobe[faultSlot]);"),
 ("assert.equal(created.appearance.base.outfitId,wardrobe.lower);","assert.equal(created.appearance.base.outfitId,wardrobe.baseSource??wardrobe.lower);"),
])
# Execute unchanged previous qualification checks against the patched compiler
# and manifest. Restrict its original upper-only loop to upper-only sources;
# lower-only additions get the separate, explicit W09 qualification below.
copy_replace(ROOT/'scripts/cas-wardrobe-qualification.mjs',ROOT/'scripts/cas-w09-previous.generated.mjs',[
 ("from '../tests/cas-studio-wardrobe-cases.mjs'","from '../experiments/cas-template-w09/cases.generated.mjs'"),
 ("const standaloneIds=Object.keys(SOURCE_GOLDEN).filter(id=>!Object.hasOwn(sourcePins,id));","const standaloneIds=Object.keys(SOURCE_GOLDEN).filter(id=>!Object.hasOwn(sourcePins,id)&&Object.hasOwn(SOURCE_GOLDEN[id],'upperIndices'));")
])

mp=stage/'wardrobe-items.json';old_raw=mp.read_bytes();old=json.loads(old_raw)
print('W09_BASE_DESCRIPTOR',json.dumps(rec(old_raw),separators=(',',':')),flush=True)
# Actual deployed W08 Pages site-passport, not the pre-integration overlay.
need(rec(old_raw)=={'bytes':736289,'sha256':'5a3f14b3c398687e474866c890acdba4917032312f0e713e51a7cffd98df74e5'},'exact published W08 descriptor')
need(old['schema']==1 and len(old['sources'])==16,'stock W08 sources')
expected_holds=[('female_casualsuit02','female_sportsuit01'),('female_top_plum01','female_sportsuit01'),('female_top_stripe01','female_sportsuit01')]
need([(x['upper'],x['lower']) for x in old['holds']]==expected_holds,'exact inherited W08 holds')
bodies={}
for sex,digest in [('male','64f179519c2a392695192fdc9af0dcc492969e1ec50a3f39709081547bf08c3e'),('female','de980437012b0eb38ad0bfda26018a15d46ddb0b46e302b652ef628c0c1ff7f6')]:
    f=old['families'][sex];need(f['body']['sha256']==digest,'canonical body pin')
    body=unpack(checked((stage/f['body']['path']).read_bytes(),f['body']))
    need(len(f['morphNames'])==26 and len(f['garmentFrame']['jointNames'])==104,'body family rig')
    bodies[sex]=[values(body,p['indices']) for p in body[0]['meshes'][0]['primitives']]
catalog={};goldens={};files={};reports={};parents={}
for id,parent,label,style,a,b in DESIGNS:
    source=old['sources'][parent];pin=PINS[parent];sex=source['sex'];family=old['families'][sex]
    need(source['partition']=={'kind':'legacy-components-v1'} and source['interface']=='waist-v1','qualified original lower base')
    original=checked((stage/source['garment']['path']).read_bytes(),pin)
    need(len(source['items']['upper']['triangleIds'])==pin['upper'] and len(source['items']['lower']['triangleIds'])==pin['lower'],'immutable W04 partition')
    # The compact lower's mesh name is its stable asset ID; standalone configure
    # can use the exact authored mask identity, not an alias.
    master,geometry=compact_lower(original,source,id)
    raw=material(master,id,style,a,b)
    hidden=source['items']['lower']['hiddenTriangleIds'];visible=[];full_indices=bodies[sex]
    need(len(hidden)==len(full_indices),'canonical mask parts')
    for ids,indices in zip(hidden,full_indices):
        need(ids==sorted(set(ids)) and len(indices)%3==0 and all(0<=t<len(indices)//3 for t in ids),'canonical lower hidden IDs')
        excluded=set(ids);visible.append([indices[3*t+k] for t in range(len(indices)//3) if t not in excluded for k in range(3)])
    cov=enc({'asset':id,'sex':sex,'indices':visible,'bodySourceSHA256':family['body']['sha256'],'axes':[0,0,0],'coveragePolicy':'template-inherited-lower-v1'})
    garment_path='i2/'+id+'-garment.glb';mask_path='i2/'+id+'-coverage.json'
    for name,payload in [(garment_path,raw),(mask_path,cov)]:
        path=stage/name;need(not path.exists(),'never overwrite '+name);path.write_bytes(payload);files[name]=rec(payload)
        dest=out/'models'/P(name).name;dest.parent.mkdir(exist_ok=True);dest.write_bytes(payload)
    entry={'sex':sex,'bodyFamily':source['bodyFamily'],'interface':source['interface'],'partition':{'kind':'whole-slot-v1','slot':'lower'},'coveragePolicy':'template-inherited-lower-v1','templateSource':parent,'baseSource':parent,'garment':{'path':garment_path,**files[garment_path]},'coverage':{'path':mask_path,**files[mask_path]},'parts':{'lower':{'label':label,'triangles':pin['lower']}}}
    catalog[id]=entry;parents[id]=parent
    mask={'hidden':sum(map(len,hidden)),'hiddenTriangleIdsJSONSHA256':sha(enc(hidden)),'visibleIndicesJSONSHA256':sha(enc(visible))}
    goldens[id]={'sex':sex,'path':garment_path,**files[garment_path],'lowerIndices':pin['lower']*3,'coverage':entry['coverage'],'templateMask':mask,'templateSource':parent,'baseSource':parent}
    reports[id]={'parent':parent,'source':source['garment'],'geometry':geometry,'master':rec(master),'style':style,'colorsRGB':[a,b],'garment':entry['garment'],'coverage':entry['coverage'],'mask':mask,'newHidden':0}
need(len({v['sha256'] for k,v in files.items() if k.endswith('.glb')})==4,'four distinct garment bytes')
need(sum(v['bytes'] for k,v in files.items())<=18_000_000,'bounded batch decoded bytes')

# Apply small exact-anchor patches to existing production modules only inside
# this disposable runner. No duplicate compiler or game code committed to main.
# Each replacement fails closed if the source drifted.
def patch(path,a,b):
    s=path.read_text();need(s.count(a)==1,'source patch anchor '+str(path)+' '+a[:60]);path.write_text(s.replace(a,b,1))
def src(name):return ROOT/'src'/name
def script(name):return ROOT/'scripts'/name
path=src('cas-wardrobe-catalog.mjs')
anchor='\n },\n holds:'
patch(path,anchor,',\n'+',\n'.join('  '+id+':'+enc(entry).decode() for id,entry in catalog.items())+anchor)
patch(path,"export function compatibleWardrobe(sex,upper,lower){",'''// Independent lower selections retain an explicitly qualified legacy base.
export function wardrobeBaseSource(sex,lower){
 const sources=WARDROBE_CATALOG.sources;
 if(typeof lower!=='string'||!Object.hasOwn(sources,lower))return null;
 const l=sources[lower];if(l.sex!==sex||!l.parts.lower)return null;
 if(l.baseSource===undefined)return l.partition.kind==='legacy-components-v1'?lower:null;
 const b=Object.hasOwn(sources,l.baseSource)?sources[l.baseSource]:null;
 if(l.partition.kind!=='whole-slot-v1'||l.partition.slot!=='lower'||l.templateSource!==l.baseSource||l.coveragePolicy!=='template-inherited-lower-v1'||!b||b.partition.kind!=='legacy-components-v1'||!b.parts.lower||b.sex!==sex||b.bodyFamily!==l.bodyFamily||b.interface!==l.interface)return null;
 return l.baseSource;
}
export function compatibleWardrobe(sex,upper,lower){''')
patch(path," const u=WARDROBE_CATALOG.sources[upper],l=WARDROBE_CATALOG.sources[lower];\n return !!(u&&l&&u.sex===sex&&l.sex===sex&&u.parts.upper&&l.parts.lower&&u.bodyFamily===l.bodyFamily&&u.interface===l.interface&&!WARDROBE_CATALOG.holds.some(p=>p.upper===upper&&p.lower===lower));",
''' const sources=WARDROBE_CATALOG.sources,base=wardrobeBaseSource(sex,lower);
 const u=Object.hasOwn(sources,upper)?sources[upper]:null,l=base?sources[lower]:null;
 return !!(u&&l&&u.sex===sex&&u.parts.upper&&u.bodyFamily===l.bodyFamily&&u.interface===l.interface&&!WARDROBE_CATALOG.holds.some(p=>p.upper===upper&&(p.lower===lower||p.lower===base)));''')
patch(path,"r?.base?.outfitId!==lower","r?.base?.outfitId!==wardrobeBaseSource(r?.base?.sex,lower)")
# Keep the schema-2 shape and preserve legacy full-base values, even for newly
# authored lower items. Restore continues preserving invalid/future IDs.
for path in [src('appearance-recipe.mjs'),stage/'editor-recipe.mjs']:
    patch(path,"compatibleWardrobe,wardrobeLabel,wardrobeSelection} from","compatibleWardrobe,wardrobeLabel,wardrobeSelection,wardrobeBaseSource} from")
    patch(path,"compatibleWardrobe,wardrobeLabel,wardrobeSelection};","compatibleWardrobe,wardrobeLabel,wardrobeSelection,wardrobeBaseSource};")
    patch(path,"r.base.outfitId!==l.model","r.base.outfitId!==wardrobeBaseSource(r.base.sex,l.model)")
path=src('cas-studio-creator-model.mjs')
patch(path,"compatibleWardrobe,wardrobeLabel} from","compatibleWardrobe,wardrobeLabel,wardrobeBaseSource} from")
patch(path,"r.base.outfitId=slots.lower.model;","r.base.outfitId=wardrobeBaseSource(sex,slots.lower.model);")
path=src('cas-runtime-catalog.mjs')
patch(path,"project,WARDROBE_SLOT_SOURCES} from","project,WARDROBE_SLOT_SOURCES,wardrobeBaseSource} from")
patch(path,"WARDROBE_SLOT_SOURCES[sex].lower.filter(id=>!CAS_RUNTIME_OUTFITS[sex].includes(id))","[...new Set(WARDROBE_SLOT_SOURCES[sex].lower.map(id=>wardrobeBaseSource(sex,id)))].filter(id=>id&&!CAS_RUNTIME_OUTFITS[sex].includes(id))")
patch(path,"effective.lower.model===r.base.outfitId","wardrobeBaseSource(r.base.sex,effective.lower.model)===r.base.outfitId")

# Lower-only masks must be exactly the qualified parent lower mask, not just
# a subset: this first material-only family inherits the same contact geometry.
path=script('cas-wardrobe-items.py')
patch(path,"\ndef build(stage):",'''
def inherited_lower_hidden(entry, mask, full_parts, kept_parts, prior):
 policy='template-inherited-lower-v1'
 need(entry.get('coveragePolicy')==policy and mask.get('coveragePolicy')==policy,'explicit inherited lower coverage policy')
 need(entry.get('partition')=={'kind':'whole-slot-v1','slot':'lower'},'template lower ownership')
 parent_id=entry.get('templateSource')
 need(isinstance(parent_id,str) and entry.get('baseSource')==parent_id and parent_id in prior,'explicit qualified lower base')
 parent=prior[parent_id]
 need(parent.get('partition')=={'kind':'legacy-components-v1'} and 'lower' in parent.get('items',{}),'qualified original lower base')
 need(all(entry.get(k)==parent.get(k) for k in ('sex','bodyFamily','interface')),'lower template body family/interface')
 parent_hidden=parent['items']['lower']['hiddenTriangleIds']
 need(entry['parts']['lower']['triangles']==len(parent['items']['lower']['triangleIds']),'unchanged lower topology count')
 need(len(full_parts)==len(kept_parts)==len(parent_hidden)==len(mask['indices']),'lower mask primitive count')
 result=[]
 for full,kept,maximum,visible in zip(full_parts,kept_parts,parent_hidden,mask['indices']):
  expected=[v for t in full if t in kept for v in t]
  need(visible==expected,'canonical lower visible triangle sequence')
  hidden=[i for i,t in enumerate(full) if t not in kept]
  need(hidden==maximum,'exact original lower hiding')
  result.append(hidden)
 return result

def build(stage):''')
patch(path,"   inherited=inherited_upper_hidden(entry,mask,[full for full,y in body_parts],kept_parts,sources)",
'''   lower_policy=entry.get('coveragePolicy')=='template-inherited-lower-v1'
   need('baseSource' not in entry or lower_policy,'lower base requires exact inherited lower policy')
   inherited=(inherited_lower_hidden if lower_policy else inherited_upper_hidden)(entry,mask,[full for full,y in body_parts],kept_parts,sources)''')
# The worker keeps the original outfit allowlist and uses the actual selected
# lower source for mesh assembly. Validate the explicit legacy base separately.
path=script('cas-wardrobe-compose.mjs')
patch(path,"check(upper!==lower&&outfit===lower,'mixed lower base');","check(upper!==lower,'mixed lower base');")
patch(path," const u=manifest.sources[upper],l=manifest.sources[lower],family=manifest.families[sex];",
''' const u=manifest.sources[upper],l=manifest.sources[lower],family=manifest.families[sex];
 const baseSource=l.baseSource??lower;
 check(outfit===baseSource,'mixed lower base');''')
patch(path," check(!manifest.holds.some(p=>p.upper===upper&&p.lower===lower),'held pair');\n check(u.items?.upper&&l.items?.lower,'slot identity');",
''' check(u.items?.upper&&l.items?.lower,'slot identity');
 if(l.baseSource!==undefined){
  const b=own(manifest.sources,baseSource)?manifest.sources[baseSource]:null;
  check(l.partition?.kind==='whole-slot-v1'&&l.partition.slot==='lower'&&l.templateSource===baseSource&&l.coveragePolicy==='template-inherited-lower-v1'&&b?.partition?.kind==='legacy-components-v1'&&b.items?.lower&&b.sex===sex&&b.bodyFamily===l.bodyFamily&&b.interface===l.interface,'qualified lower base');
  check(same(l.items.lower.hiddenTriangleIds,b.items.lower.hiddenTriangleIds)&&l.parts.lower.triangles===b.parts.lower.triangles,'exact inherited lower contract');
 }else check(l.partition?.kind==='legacy-components-v1','qualified lower base');
 check(!manifest.holds.some(p=>p.upper===upper&&(p.lower===lower||p.lower===baseSource)),'held pair');''')
patch(path,"  lower.garment,lower.coverage,lower.coverageTemplate,lower.items.lower.fingerprint,","  lower.garment,lower.coverage,lower.coverageTemplate,lower.items.lower.fingerprint,...(lower.baseSource?[lower.baseSource]:[]),")
patch(path,"export function prepareWardrobe({body,upper,lower,manifest,selection,sex}){","export function prepareWardrobe({body,upper,lower,manifest,selection,sex,outfit}){")
patch(path," const plan=resolveWardrobe(manifest,sex,selection?.lower,selection),{family}=plan;",
''' const baseSource=manifest?.sources?.[selection?.lower]?.baseSource??selection?.lower;
 const plan=resolveWardrobe(manifest,sex,outfit??baseSource,selection),{family}=plan;''')
old_compose=(stage/'wardrobe-compose.mjs').read_bytes()
need(sha(old_compose)=='8607d40d98a45e4141aba4b846aa24e84f19fdf725169d3e3f3e3e414287b173','exact published composer')
new_compose=path.read_bytes();(stage/'wardrobe-compose.mjs').write_bytes(new_compose)
worker=stage/'editor-body-worker.mjs'
patch(worker,'./wardrobe-compose.mjs?v='+sha(old_compose),'./wardrobe-compose.mjs?v='+sha(new_compose))
# Rebuild with the actual intake builder, including lower policy. New compiler
# identity intentionally invalidates modular cache entries; old item data stays exact.
spec=importlib.util.spec_from_file_location('w09_items',script('cas-wardrobe-items.py'));items=importlib.util.module_from_spec(spec);spec.loader.exec_module(items)
files.update(items.build(stage));new=json.loads(mp.read_bytes())
need(set(new['sources'])==set(old['sources'])|set(catalog),'only four new sources')
need(all(new['sources'][k]==v for k,v in old['sources'].items()),'all original descriptors unchanged')
need(all(new[k]==v for k,v in old.items() if k not in ('sources','implementation','compositionVersion')),'unchanged families/holds/legacy aliases')
need(new['compositionVersion']!=old['compositionVersion'],'changed compiler invalidates cache')
for id,v in reports.items():
    item=new['sources'][id]['items']['lower'];parent=old['sources'][v['parent']]['items']['lower']
    need(item['hiddenTriangleIds']==parent['hiddenTriangleIds'],'exact parent lower hiding '+id)
    need(item['triangleIds']==list(range(len(parent['triangleIds']))),'whole authored compact lower '+id)
cache=stage/'editor-verified-cache.mjs'
patch(cache,'export async function fetchOriginal(','Object.assign(assets,'+enc(files).decode()+');\nexport async function fetchOriginal(')

# Full all-pair admission for exact material derivatives of an already
# compatible parent, with old held pairs inherited rather than copied away.
pairs=[]
for id,parent in parents.items():
    e=catalog[id]
    for upper,u in old['sources'].items():
        if u['sex']!=e['sex'] or 'upper' not in u['items']:continue
        if any(h['upper']==upper and h['lower']==parent for h in old['holds']):continue
        pairs.append({'sex':e['sex'],'upper':upper,'lower':id,'baseSource':parent,'legacy':None})
need(len(pairs)==29,'29 newly qualified candidate pairs')
# Six representative actual game cases; one cold lower failure and both new
# independent slots in each sex. Every lower gets at least one native case.
native=[
 ('male_jeans_indigo01','male_casualsuit02','male_casualsuit02',True),
 ('male_trousers_sand01','male_crewneck01','male_casualsuit02',False),
 ('male_jeans_indigo01','male_sweater01','male_casualsuit02',False),
 ('female_shorts_olive01','female_top_plum01','female_casualsuit02',False),
 ('female_sport_navy01','female_sport_teal01','female_sportsuit01',False),
 ('female_shorts_olive01','female_sportsuit01','female_sportsuit01',False)
]
cases=[]
for i,(lower,upper,initial,fault) in enumerate(native):
    e=catalog[lower];p=old['sources'][upper];sex=e['sex'];parent=parents[lower]
    need(any(x['upper']==upper and x['lower']==lower for x in pairs),'native case admitted')
    cases.append({'id':lower+'-'+upper,'sex':sex,'upper':upper,'lower':lower,'baseSource':parent,'initial':initial,'footwear':'sneakers' if sex=='male' else 'mary_jane','indices':[p['parts']['upper']['triangles']*3,goldens[lower]['lowerIndices']],'bodyAxes':[.5,-.4,.35] if i%2==0 else [.9,.9,.9],'seatSource':parent,'failureSource':lower if fault else None})
need(len(cases)==6,'six native cases')
cases_path=ROOT/'experiments/cas-template-w09/cases.generated.mjs'
cases_path.write_text("import {SOURCE_GOLDEN as oldSources,SUPPORTED_PAIR_GOLDEN as oldPairs,FOOTWEAR_GOLDEN,LOWER_PART_GOLDEN,STANDING_ENDPOINTS,W08_HOLDS} from '../../tests/cas-studio-wardrobe-cases.mjs';\n"+
 "export {FOOTWEAR_GOLDEN,LOWER_PART_GOLDEN,STANDING_ENDPOINTS,W08_HOLDS};\n"+
 'export const SOURCE_GOLDEN=Object.freeze({...oldSources,...'+enc(goldens).decode()+'});\n'+
 'export const SUPPORTED_PAIR_GOLDEN=oldPairs;\n'+
 'export const W09_LOWER_GOLDEN=Object.freeze('+enc(goldens).decode()+');\n'+
 'export const W09_PAIRS=Object.freeze('+enc(pairs).decode()+');\n'+
 'export const WARDROBE_CASES=Object.freeze('+enc(cases).decode()+');\n'+
 "export function wardrobeCase(id){const c=WARDROBE_CASES.find(v=>v.id===id);if(!c)throw Error('unknown W09 case '+id);return c;}\n")
for path,rows in [('cases.json',cases),('pairs.json',pairs),('catalog-additions.json',catalog),('source-goldens.json',goldens)]:
    (out/path).write_bytes(enc(rows))
(out/'manufacture.json').write_bytes(enc({'schema':1,'scope':'unpublished lower material derivatives','originalManifest':rec(old_raw),'candidateManifest':rec(mp.read_bytes()),'items':reports,'oldDescriptorsUnchanged':True,'geometryEdits':0,'newHidden':0,'nativeCases':len(cases),'newPairs':len(pairs),'holdsUnchanged':True,'batchBytes':sum(v['bytes'] for k,v in files.items() if k.startswith('i2/'))}))
print('W09_MANUFACTURED',json.dumps({'items':len(reports),'nativeCases':len(cases),'newPairs':len(pairs),'newHidden':0,'manifest':rec(mp.read_bytes())},separators=(',',':')),flush=True)
