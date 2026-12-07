#!/usr/bin/env python3
"""W08 female family transfer, using the existing W04 partition and W07 materials.
Exact authored upper subset; no new fit solver or mask expansion.
Only a disposable CI checkout is patched, never committed product files.
"""
import copy, hashlib, importlib.util, io, json, pathlib, struct, sys, math
from PIL import Image
P=pathlib.Path
ROOT=P(__file__).resolve().parents[2]
stage=P(sys.argv[1]).resolve();out=P(sys.argv[2]).resolve();out.mkdir(parents=True,exist_ok=True)
def need(ok,why):
    if not ok: raise ValueError('W08 '+why)
def sha(raw): return hashlib.sha256(raw).hexdigest()
def rec(raw): return {'bytes':len(raw),'sha256':sha(raw)}
def enc(v): return json.dumps(v,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode()
def checked(raw,pin):
    need(rec(raw)=={k:pin[k] for k in ('bytes','sha256')},'pinned source bytes')
    return raw
PINS={
 'female_casualsuit02':{'bytes':3678512,'sha256':'c1d8af4ae7b06a0ce0e8cb338733aa955d9f0fd118f48ba9eedc15aa0213cfb8','triangles':2524,'lower':2964},
 'female_sportsuit01':{'bytes':2164204,'sha256':'eff0b093a1e5fae594320234fd6db5aeb292c3ec88747d60a0bb4d08824f0271','triangles':1724,'lower':1712}
}
DESIGNS=[
 ('female_top_plum01','female_casualsuit02','Сливовый топ','solid',(115,66,100),(115,66,100)),
 ('female_top_stripe01','female_casualsuit02','Полосатый топ','stripe',(69,94,119),(228,216,200)),
 ('female_sport_teal01','female_sportsuit01','Бирюзовый спорттоп','solid',(46,117,112),(46,117,112)),
 ('female_sport_graphite01','female_sportsuit01','Графитовый спорттоп','grid',(58,64,75),(106,117,135))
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
def compact_upper(raw,source,id):
    # Same compact upper-only export contract as W06 R3.1:
    # stable selected triangle order, deterministic source-vertex remap, exact
    # bytes of all retained attributes/targets/binds, no modelling edits.
    g=unpack(raw);orig,bin0=g;mesh=orig['meshes'][0];p=mesh['primitives'][0];skin=orig['skins'][0]
    need(len(orig['meshes'])==1 and len(mesh['primitives'])==1 and len(orig['skins'])==1 and not orig.get('animations'),'single garment, no animated accessor references')
    need(not orig.get('extensionsRequired') and not p.get('extensions'),'no required/primitive extensions')
    need(len(p['targets'])==26 and len(mesh['extras']['targetNames'])==26 and len(skin['joints'])==104,'canonical female rig/morph grid')
    idx=values(g,p['indices']);upper=source['items']['upper']['triangleIds'];lower=source['items']['lower']['triangleIds']
    need(upper==sorted(set(upper)) and lower==sorted(set(lower)) and set(upper).isdisjoint(lower) and sorted(upper+lower)==list(range(len(idx)//3)),'complete immutable W04 partition')
    selected=[idx[3*t+k] for t in upper for k in range(3)]
    vertices=sorted(set(selected));lower_vertices={idx[3*t+k] for t in lower for k in range(3)}
    need(set(vertices).isdisjoint(lower_vertices) and len(vertices)>0,'upper/lower disjoint source vertices')
    count=orig['accessors'][p['attributes']['POSITION']]['count'];need(all(0<=v<count for v in vertices),'source vertex range')
    remap={v:i for i,v in enumerate(vertices)}
    j=copy.deepcopy(orig);j['bufferViews']=[];j['accessors']=[];j['images']=[];j['textures']=[];j['samplers']=[]
    # Original geometry and UVs are retained; old full-outfit material/texture
    # is intentionally removed before applying an original W07-style material.
    j['materials']=[{'name':'LifeSim.W08.base','doubleSided':True,'alphaMode':'OPAQUE','pbrMetallicRoughness':{'baseColorFactor':[.3,.3,.3,1],'metallicFactor':0,'roughnessFactor':.91}}]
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
    need(cj['nodes']==orig['nodes'] and cj['skins'][0]['joints']==skin['joints'] and cj['meshes'][0]['extras']==mesh['extras'],'exact female rig and target identities')
    need(tuple(vertices[v] for v in values(check,cp['indices']))==tuple(selected),'exact original upper triangle sequence')
    need(raw_accessor(check,cj['skins'][0]['inverseBindMatrices'])[0]==raw_ib,'exact inverse binds')
    for label,i,d,w in witness:
        need(sha(raw_accessor(check,i)[0])==d and (w is None or d==w),'exact retained accessor '+label)
    return result,{'sourceUpperTriangles':len(upper),'sourceLowerTriangles':len(lower),'retainedVertices':len(vertices),'accessorReceipts':len(witness),'sourceUpperTriangleIdsSHA256':sha(enc(upper)),'sourceVertexMapSHA256':sha(enc(vertices)),'exactAllRetainedAccessorBytes':True,'geometryEdits':0}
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
    m={'name':'LifeSim.W08.'+id,'doubleSided':True,'alphaMode':'OPAQUE',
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

mp=stage/'wardrobe-items.json';old_raw=mp.read_bytes();old=json.loads(old_raw)
print('W08_BASE_DESCRIPTOR',json.dumps(rec(old_raw),separators=(',',':')),flush=True)
# Exact deployed W07 site passport, not the pre-integration diagnostic receipt.
need(rec(old_raw)=={'bytes':653711,'sha256':'8b0d16a57edbd0b783953763887190c1cd737f59eb514f158a10398c9a2e328a'},'exact published W07 descriptor')
need(old['schema']==1 and len(old['sources'])==12,'stock W07 sources')
need(old['holds']==[{'upper':'female_casualsuit02','lower':'female_sportsuit01','reason':'existing-unqualified-pair'}],'preserve original female reverse HOLD')
family=old['families']['female'];body_raw=checked((stage/family['body']['path']).read_bytes(),family['body']);body=unpack(body_raw)
need(len(family['morphNames'])==26 and len(family['garmentFrame']['jointNames'])==104,'female body-family contract')
full_indices=[values(body,p['indices']) for p in body[0]['meshes'][0]['primitives']]
catalog={};goldens={};files={};reports={};new_holds=[];masters={}
for id,parent,label,style,a,b in DESIGNS:
    source=old['sources'][parent];pin=PINS[parent]
    need(source['sex']=='female' and source['bodyFamily']=='cas-i2-female-v1' and source['interface']=='waist-v1','female source family')
    original=checked((stage/source['garment']['path']).read_bytes(),pin)
    need(len(source['items']['upper']['triangleIds'])==pin['triangles'] and len(source['items']['lower']['triangleIds'])==pin['lower'],'immutable W04 source partitions')
    if parent not in masters:masters[parent]=compact_upper(original,source,parent+'_master')
    master,geometry=masters[parent]
    # The per-item materials reuse W07's exact textile routine. Mesh name
    # remains master identity so reference configure can bind source aliases.
    raw=material(master,id,style,a,b)
    hidden=source['items']['upper']['hiddenTriangleIds'];visible=[]
    need(len(hidden)==len(full_indices),'canonical female mask parts')
    for ids,indices in zip(hidden,full_indices):
        need(ids==sorted(set(ids)) and len(indices)%3==0 and all(0<=t<len(indices)//3 for t in ids),'canonical hidden IDs')
        excluded=set(ids);visible.append([indices[3*t+k] for t in range(len(indices)//3) if t not in excluded for k in range(3)])
    cov=enc({'asset':id,'sex':'female','indices':visible,'bodySourceSHA256':family['body']['sha256'],'axes':[0,0,0],'coveragePolicy':'template-inherited-upper-v1'})
    garment_path='i2/'+id+'-garment.glb';mask_path='i2/'+id+'-coverage.json'
    for name,payload in [(garment_path,raw),(mask_path,cov)]:
        path=stage/name;need(not path.exists(),'never overwrite '+name);path.write_bytes(payload);files[name]=rec(payload)
        dest=out/'models'/P(name).name;dest.parent.mkdir(exist_ok=True);dest.write_bytes(payload)
    entry={'sex':'female','bodyFamily':source['bodyFamily'],'interface':source['interface'],'partition':{'kind':'whole-slot-v1','slot':'upper'},'coveragePolicy':'template-inherited-upper-v1','templateSource':parent,'garment':{'path':garment_path,**files[garment_path]},'coverage':{'path':mask_path,**files[mask_path]},'parts':{'upper':{'label':label,'triangles':pin['triangles']}}}
    catalog[id]=entry
    mask={'hidden':sum(map(len,hidden)),'hiddenTriangleIdsJSONSHA256':sha(enc(hidden)),'visibleIndicesJSONSHA256':sha(enc(visible))}
    goldens[id]={'sex':'female','path':garment_path,**files[garment_path],'upperIndices':pin['triangles']*3,'coverage':entry['coverage'],'templateMask':mask,'templateSource':parent}
    if parent=='female_casualsuit02':new_holds.append({'upper':id,'lower':'female_sportsuit01','reason':'inherited-parent-held-pair'})
    reports[id]={'parent':parent,'source':source['garment'],'geometry':geometry,'master':rec(master),'style':style,'colorsRGB':[a,b],'garment':entry['garment'],'coverage':entry['coverage'],'mask':mask,'newHidden':0}
need(len({v['sha256'] for k,v in files.items() if k.endswith('.glb')})==4,'four distinct garment bytes')
need(sum(v['bytes'] for v in files.values())<=18_000_000,'bounded batch decoded bytes')
path=ROOT/'src/cas-wardrobe-catalog.mjs';s=path.read_text();anchor='\n },\n holds:'
need(s.count(anchor)==1,'catalog insertion')
s=s.replace(anchor,',\n'+',\n'.join('  '+id+':'+enc(entry).decode() for id,entry in catalog.items())+anchor,1)
anchor="holds:[{upper:'female_casualsuit02',lower:'female_sportsuit01',reason:'existing-unqualified-pair'}]"
need(s.count(anchor)==1,'existing HOLD insertion')
s=s.replace(anchor,anchor[:-1]+','+','.join(enc(v).decode() for v in new_holds)+']',1);path.write_text(s)
spec=importlib.util.spec_from_file_location('w08_items',ROOT/'scripts/cas-wardrobe-items.py');items=importlib.util.module_from_spec(spec);spec.loader.exec_module(items)
files.update(items.build(stage));new=json.loads(mp.read_bytes())
need(set(new['sources'])==set(old['sources'])|set(catalog),'only four new sources')
need(all(new['sources'][k]==v for k,v in old['sources'].items()),'all original descriptors unchanged')
need(all(new[k]==v for k,v in old.items() if k not in ('sources','holds')),'unchanged families/compiler/aliases')
need(new['holds']==old['holds']+new_holds,'exact inherited HOLD extensions')
for id,v in reports.items():
    item=new['sources'][id]['items']['upper']
    need(item['hiddenTriangleIds']==old['sources'][v['parent']]['items']['upper']['hiddenTriangleIds'],'exact parent hiding '+id)
    need(item['triangleIds']==list(range(v['geometry']['sourceUpperTriangles'])),'whole authored compact upper '+id)
cache=stage/'editor-verified-cache.mjs';s=cache.read_text();anchor='export async function fetchOriginal('
need(s.count(anchor)==1,'cache receipt insertion');cache.write_text(s.replace(anchor,'Object.assign(assets,'+enc(files).decode()+');\n'+anchor,1))
cases=[];pairs=[]
for i,(id,parent,label,style,a,b) in enumerate(DESIGNS):
    for bottom,lower,count in [('shorts','female_casualsuit02',8892),('sport','female_sportsuit01',5136)]:
        if parent=='female_casualsuit02' and bottom=='sport':continue
        pairs.append({'sex':'female','upper':id,'lower':lower,'legacy':None})
        cases.append({'id':id+'-'+bottom,'sex':'female','upper':id,'lower':lower,'initial':parent,'footwear':'mary_jane','indices':[goldens[id]['upperIndices'],count],'bodyAxes':[.5,-.4,.35] if bottom=='shorts' else [.9,.9,.9],'seatSource':lower,'failureSource':id if id=='female_top_plum01' else None})
need(len(cases)==6 and len(pairs)==6,'six admitted representative native pairs')
cases_path=ROOT/'experiments/cas-template-w08/cases.generated.mjs'
cases_path.write_text("import {SOURCE_GOLDEN as oldSources,SUPPORTED_PAIR_GOLDEN as oldPairs,FOOTWEAR_GOLDEN,LOWER_PART_GOLDEN,STANDING_ENDPOINTS} from '../../tests/cas-studio-wardrobe-cases.mjs';\n"+
 "export {FOOTWEAR_GOLDEN,LOWER_PART_GOLDEN,STANDING_ENDPOINTS};\n"+
 'export const SOURCE_GOLDEN=Object.freeze({...oldSources,...'+enc(goldens).decode()+'});\n'+
 'export const SUPPORTED_PAIR_GOLDEN=Object.freeze([...oldPairs,...'+enc(pairs).decode()+']);\n'+
 'export const WARDROBE_CASES=Object.freeze('+enc(cases).decode()+');\n'+
 'export const W08_HOLDS=Object.freeze('+enc(new_holds).decode()+');\n'+
 "export function wardrobeCase(id){const c=WARDROBE_CASES.find(v=>v.id===id);if(!c)throw Error('unknown W08 case '+id);return c;}\n")
def copy_replace(src,dst,replacements):
    s=src.read_text()
    for a,b in replacements:
        need(s.count(a)==1,'test reuse anchor '+a)
        s=s.replace(a,b,1)
    dst.write_text(s)
copy_replace(ROOT/'tests/cas-studio-production-browser.mjs',ROOT/'tests/cas-w08-native.generated.mjs',[
 ("from './cas-studio-wardrobe-cases.mjs'","from '../experiments/cas-template-w08/cases.generated.mjs'"),
 ("    await selectGarment('upper',wardrobe.initial);await pairIs(wardrobe.initial,wardrobe.initial);",
  "    if(wardrobe.initial==='female_casualsuit02'){await tap('studio-tile-outfit-'+wardrobe.initial);await ready();}\n    await selectGarment('upper',wardrobe.initial);await pairIs(wardrobe.initial,wardrobe.initial);")])
copy_replace(ROOT/'scripts/cas-wardrobe-qualification.mjs',ROOT/'scripts/cas-w08-qualification.generated.mjs',[
 ("import {SOURCE_GOLDEN,LOWER_PART_GOLDEN,SUPPORTED_PAIR_GOLDEN} from '../tests/cas-studio-wardrobe-cases.mjs';",
  "import {SOURCE_GOLDEN,LOWER_PART_GOLDEN,SUPPORTED_PAIR_GOLDEN,W08_HOLDS} from '../experiments/cas-template-w08/cases.generated.mjs';"),
 ("assert.equal(entry.templateSource,'male_casualsuit02');","assert.equal(entry.templateSource,golden.templateSource??'male_casualsuit02');"),
 ('assert.equal(standaloneSources.length,8);assert.equal(standalonePairs.length,16);assert.equal(standaloneSamples.length,128);',
  'assert.equal(standaloneSources.length,12);assert.equal(standalonePairs.length,22);assert.equal(standaloneSamples.length,176);\nfor(const h of W08_HOLDS){assert.equal(compatibleWardrobe("female",h.upper,h.lower),false);assert.throws(()=>resolveWardrobe(manifest,"female",h.lower,{schema:1,upper:h.upper,lower:h.lower}),/held pair/);}'),
])
(out/'cases.json').write_bytes(enc(cases));(out/'catalog-additions.json').write_bytes(enc(catalog));(out/'source-goldens.json').write_bytes(enc(goldens));(out/'holds.json').write_bytes(enc(new_holds))
(out/'manufacture.json').write_bytes(enc({'schema':1,'scope':'unpublished female-template transfer','originalManifest':rec(old_raw),'candidateManifest':rec(mp.read_bytes()),'items':reports,'oldDescriptorsUnchanged':True,'geometryEdits':0,'newHidden':0,'nativeCases':len(cases),'newPairs':len(pairs),'holds':new_holds,'batchBytes':sum(v['bytes'] for k,v in files.items() if k.startswith('i2/'))}))
print('W08_MANUFACTURED',json.dumps({'items':len(reports),'nativeCases':len(cases),'newPairs':len(pairs),'newHidden':0,'manifest':rec(mp.read_bytes()),'holds':new_holds},separators=(',',':')),flush=True)
