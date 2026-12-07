#!/usr/bin/env python3
"""W07: author six additive upper candidates from verified W06 masters.
Only modifies a disposable public QA checkout after original staging.
No product source is committed by this script; no hidden skin is added.
"""
import copy, hashlib, importlib.util, io, json, pathlib, struct, sys
from PIL import Image
P=pathlib.Path
ROOT=P(__file__).resolve().parents[2]
stage=P(sys.argv[1]).resolve(); fit=P(sys.argv[2]).resolve(); out=P(sys.argv[3]).resolve()
out.mkdir(parents=True,exist_ok=True)
def need(ok,why):
    if not ok: raise ValueError('W07 '+why)
def sha(raw): return hashlib.sha256(raw).hexdigest()
def rec(raw): return {'bytes':len(raw),'sha256':sha(raw)}
def enc(value): return json.dumps(value,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode()
def checked(raw,pin):
    need(rec(raw)=={k:pin[k] for k in ('bytes','sha256')},'pinned bytes')
    return raw
PINS={
 'male_sweater01':{'bytes':2544272,'sha256':'b6deaf302ea8f3570cd1ada466fff6ed51acd0c9ef60f9f9e888253323111e9a','triangles':2264,'hidden':3862,'visible':'254b569be4ff1d4903cbd27649693c8fa2c3b3d3425165ece028de80e19ab8da','hiddenHash':'c0140348d7cda9e735e9593053b77b5cbdd00540466c58b868881d5c70dfb44b'},
 'male_crewneck01':{'bytes':614812,'sha256':'514c53c3aa2276ff099cabc2f9aec2c78baae2c9f2ec8fa750e44b2ced96b15c','triangles':1368,'hidden':2534,'visible':'e7287c888ccd3c5a9bec0a461e8676535b503d57a651a890585f99aec48be512','hiddenHash':'b340bcd21aa7ff9da2f5473d5e4bc748e52e0e53843711383a063e9027f26278'}
}
# The two geometry derivatives must pass the same 27-state bounded authoring
# gate. Four other garments keep absolutely identical authored geometry.
DESIGNS=[
 ('male_tee_navy01','male_crewneck01','Тёмно-синяя футболка','solid',(33,55,83),(33,55,83),False),
 ('male_tee_stripe01','male_crewneck01','Полосатая футболка','stripe',(39,75,105),(225,215,193),False),
 ('male_tee_relaxed01','male_crewneck01','Терракотовая футболка','solid',(177,91,61),(177,91,61),True),
 ('male_knit_sage01','male_sweater01','Шалфейный свитер','knit',(106,135,112),(106,135,112),False),
 ('male_knit_grid01','male_sweater01','Свитер в клетку','grid',(74,81,91),(145,157,166),False),
 ('male_knit_relaxed01','male_sweater01','Бордовый свитер','knit',(112,43,59),(112,43,59),True)
]
def unpack(raw):
    need(len(raw)>=28 and struct.unpack_from('<III',raw)==(0x46546c67,2,len(raw)),'GLB header')
    n,kind=struct.unpack_from('<II',raw,12)
    need(kind==0x4e4f534a and n%4==0,'JSON chunk')
    j=json.loads(raw[20:20+n])
    size,kind=struct.unpack_from('<II',raw,20+n)
    need(kind==0x004e4942 and size%4==0 and 28+n+size==len(raw),'BIN chunk')
    need(len(j['buffers'])==1 and j['buffers'][0]['byteLength']<=size,'single embedded buffer')
    return j,raw[28+n:]
def pack(j,b):
    b=b+b'\0'*((-len(b))%4);j['buffers'][0]['byteLength']=len(b)
    raw=enc(j);raw+=b' '*((-len(raw))%4)
    return struct.pack('<IIIII',0x46546c67,2,28+len(raw)+len(b),len(raw),0x4e4f534a)+raw+struct.pack('<II',len(b),0x004e4942)+b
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
    m={'name':'LifeSim.W07.'+id,'doubleSided':True,'alphaMode':'OPAQUE',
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
need(old['schema']==1 and len(old['sources'])==6,'exact published source count')
need(set(old['sources'])=={'male_casualsuit02','male_elegantsuit01','female_casualsuit02','female_sportsuit01',*PINS},'exact existing source identities')
catalog={};goldens={};files={};report={}
for id,parent,label,style,a,b,relaxed in DESIGNS:
    source=old['sources'][parent];pin=PINS[parent]
    original=checked((stage/source['garment']['path']).read_bytes(),pin)
    mask_raw=checked((stage/source['coverage']['path']).read_bytes(),source['coverage']);mask=json.loads(mask_raw)
    hidden=source['items']['upper']['hiddenTriangleIds']
    need(sha(enc(mask['indices']))==pin['visible'] and sha(enc(hidden))==pin['hiddenHash'] and sum(map(len,hidden))==pin['hidden'],'exact W06 mask')
    need(mask['asset']==parent and mask['coveragePolicy']=='template-inherited-upper-v1','inherited mask contract')
    variant=original;fit_report=None
    if relaxed:
        fit_report=json.loads((fit/(parent+'.json')).read_bytes())
        need(fit_report['source']=={'id':parent,**rec(original)},'fit parent receipt')
        variant=checked((fit/(parent+'.glb')).read_bytes(),fit_report['variant'])
        need(len(fit_report['morphs'])==26,'all 27 fit states')
        for s in [fit_report['base'],*fit_report['morphs']]:
            need(0.001<=s['maxDisplacementM']<=.02 and s['nonTrunkMaxM']<=.001 and s['changedVertices']>=30,'bounded fit evidence')
    raw=material(variant,id,style,a,b)
    # Exact visible-index sequence; only stable source alias changes.
    mask['asset']=id;cov=enc(mask)
    need(sha(enc(mask['indices']))==pin['visible'],'no coverage change')
    garment_path='i2/'+id+'-garment.glb';mask_path='i2/'+id+'-coverage.json'
    for name,payload in [(garment_path,raw),(mask_path,cov)]:
        path=stage/name;need(not path.exists(),'never overwrite '+name)
        path.write_bytes(payload);files[name]=rec(payload)
        dest=out/'models'/P(name).name;dest.parent.mkdir(exist_ok=True);dest.write_bytes(payload)
    entry={k:copy.deepcopy(source[k]) for k in ('sex','bodyFamily','interface','partition','coveragePolicy','templateSource')}
    entry.update(garment={'path':garment_path,**files[garment_path]},coverage={'path':mask_path,**files[mask_path]},parts={'upper':{'label':label,'triangles':pin['triangles']}})
    # Existing canonical maximum is male_casualsuit02; exact narrower parent
    # mask additionally checked above and after independent descriptor build.
    need(entry['templateSource']=='male_casualsuit02','original qualified maximum')
    catalog[id]=entry
    goldens[id]={'sex':'male','path':garment_path,**files[garment_path],'upperIndices':pin['triangles']*3,'coverage':entry['coverage'],
      'templateMask':{'hidden':pin['hidden'],'hiddenTriangleIdsJSONSHA256':pin['hiddenHash'],'visibleIndicesJSONSHA256':pin['visible']}}
    report[id]={'parent':parent,'label':label,'style':style,'colorsRGB':[a,b],'fit':fit_report,'garment':entry['garment'],'coverage':entry['coverage'],'hidden':pin['hidden'],'newHidden':0}
need(len({v['sha256'] for k,v in files.items() if k.endswith('.glb')})==6,'six distinct garment bytes')
need(sum(v['bytes'] for v in files.values())<=18_000_000,'batch decoded budget')
# Reuse actual production intake; append after the existing qualified parents.
path=ROOT/'src/cas-wardrobe-catalog.mjs';source=path.read_text();anchor='\n },\n holds:'
need(source.count(anchor)==1,'catalog insertion')
source=source.replace(anchor,',\n'+',\n'.join('  '+id+':'+enc(entry).decode() for id,entry in catalog.items())+anchor,1)
path.write_text(source)
spec=importlib.util.spec_from_file_location('w07_items',ROOT/'scripts/cas-wardrobe-items.py')
items=importlib.util.module_from_spec(spec);spec.loader.exec_module(items)
files.update(items.build(stage));new=json.loads(mp.read_bytes())
need(set(new['sources'])==set(old['sources'])|set(catalog),'only new six sources')
need(all(new['sources'][k]==v for k,v in old['sources'].items()),'all original descriptors identical')
need(all(new[k]==v for k,v in old.items() if k!='sources'),'unchanged compiler, family, holds and aliases')
for id,v in report.items():
    need(new['sources'][id]['items']['upper']['hiddenTriangleIds']==old['sources'][v['parent']]['items']['upper']['hiddenTriangleIds'],'exact parent descriptor hiding '+id)
    need(new['sources'][id]['items']['upper']['triangleIds']==old['sources'][v['parent']]['items']['upper']['triangleIds'],'exact parent triangle sequence '+id)
cache=stage/'editor-verified-cache.mjs';s=cache.read_text();anchor='export async function fetchOriginal('
need(s.count(anchor)==1,'cache receipt insertion')
cache.write_text(s.replace(anchor,'Object.assign(assets,'+enc(files).decode()+');\n'+anchor,1))
# Build-only golden extension. No production test is weakened or edited in Git.
cases_path=ROOT/'experiments/cas-template-w07/cases.generated.mjs'
cases=[]
pairs=[]
for i,(id,parent,label,style,a,b,relaxed) in enumerate(DESIGNS):
    for bottom,lower,count in [('jeans','male_casualsuit02',5136),('trousers','male_elegantsuit01',7878)]:
        pairs.append({'sex':'male','upper':id,'lower':lower,'legacy':None})
        # Both bottoms for geometry edits; alternating one for material-only.
        if not relaxed and (bottom=='jeans')!=(i%2==0):continue
        cases.append({'id':id+'-'+bottom,'sex':'male','upper':id,'lower':lower,'initial':'male_casualsuit02','footwear':'sneakers',
           'indices':[goldens[id]['upperIndices'],count],'bodyAxes':[.5,-.4,.35] if bottom=='jeans' else [.9,.9,.9],'seatSource':lower,'failureSource':None})
cases_path.write_text("import {SOURCE_GOLDEN as oldSources,SUPPORTED_PAIR_GOLDEN as oldPairs,FOOTWEAR_GOLDEN,LOWER_PART_GOLDEN,STANDING_ENDPOINTS} from '../../tests/cas-studio-wardrobe-cases.mjs';\n"+
 "export {FOOTWEAR_GOLDEN,LOWER_PART_GOLDEN,STANDING_ENDPOINTS};\n"+
 'export const SOURCE_GOLDEN=Object.freeze({...oldSources,...'+enc(goldens).decode()+'});\n'+
 'export const SUPPORTED_PAIR_GOLDEN=Object.freeze([...oldPairs,...'+enc(pairs).decode()+']);\n'+
 'export const WARDROBE_CASES=Object.freeze('+enc(cases).decode()+');\n'+
 "export function wardrobeCase(id){const c=WARDROBE_CASES.find(v=>v.id===id);if(!c)throw Error('unknown W07 case '+id);return c;}\n")
def copy_replace(src,dst,replacements):
    s=src.read_text()
    for a,b in replacements:
        need(s.count(a)==1,'test reuse anchor '+a)
        s=s.replace(a,b,1)
    dst.write_text(s)
copy_replace(ROOT/'tests/cas-studio-production-browser.mjs',ROOT/'tests/cas-w07-native.generated.mjs',[
 ("from './cas-studio-wardrobe-cases.mjs'","from '../experiments/cas-template-w07/cases.generated.mjs'")])
copy_replace(ROOT/'scripts/cas-wardrobe-qualification.mjs',ROOT/'scripts/cas-w07-qualification.generated.mjs',[
 ("from '../tests/cas-studio-wardrobe-cases.mjs'","from '../experiments/cas-template-w07/cases.generated.mjs'"),
 ('assert.equal(standaloneSources.length,2);assert.equal(standalonePairs.length,4);assert.equal(standaloneSamples.length,32);',
  'assert.equal(standaloneSources.length,8);assert.equal(standalonePairs.length,16);assert.equal(standaloneSamples.length,128);')])
need(len(cases)==8 and len(pairs)==12,'declared scoped native and structural cases')
(out/'cases.json').write_bytes(enc(cases))
(out/'catalog-additions.json').write_bytes(enc(catalog));(out/'source-goldens.json').write_bytes(enc(goldens))
(out/'manufacture.json').write_bytes(enc({'schema':1,'scope':'unpublished diagnostic','originalManifest':rec(old_raw),'candidateManifest':rec(mp.read_bytes()),'items':report,'oldDescriptorsUnchanged':True,'geometryVariants':2,'materialOnly':4,'newHidden':0,'nativeCases':len(cases),'newPairs':len(pairs),'batchBytes':sum(v['bytes'] for k,v in files.items() if k.startswith('i2/'))}))
print('W07_MANUFACTURED',json.dumps({'items':len(report),'nativeCases':len(cases),'newPairs':len(pairs),'newHidden':0,'manifest':rec(mp.read_bytes())},separators=(',',':')),flush=True)
