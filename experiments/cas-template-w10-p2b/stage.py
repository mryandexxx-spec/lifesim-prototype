"""W10 P2b: stage only the exact R2 approved diagnostic asset.
Never use this overlay for a production deployment."""
import hashlib, importlib.util, json, pathlib, sys, zipfile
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
files={}
for name,source in [('i2/'+ID+'-garment.glb','mid-sleeve.glb'),('i2/'+ID+'-coverage.json','mid-sleeve-coverage.json')]:
    target=stage/name;need(not target.exists(),'never overwrite '+name);target.write_bytes(payload[source]);files[name]=rec(payload[source])
gp='i2/'+ID+'-garment.glb';cp='i2/'+ID+'-coverage.json'
entry={'sex':'male','bodyFamily':parent['bodyFamily'],'interface':parent['interface'],'partition':{'kind':'whole-slot-v1','slot':'upper'},'coveragePolicy':'template-inherited-upper-v1','templateSource':'male_sweater01','garment':{'path':gp,**files[gp]},'coverage':{'path':cp,**files[cp]},'parts':{'upper':{'label':'Рукав три четверти','triangles':1944}}}
catalog=ROOT/'src/cas-wardrobe-catalog.mjs'
need(git_blob(catalog.read_bytes())=='93041b20d44f76807e3c0b3b05484be6f55ac3c5','exact stock catalog')
patch(catalog,'\n },\n holds:',',\n  '+ID+':'+enc(entry).decode()+'\n },\n holds:')
spec=importlib.util.spec_from_file_location('w10_items',ROOT/'scripts/cas-wardrobe-items.py')
items=importlib.util.module_from_spec(spec);spec.loader.exec_module(items)
files.update(items.build(stage));new=json.loads(mp.read_bytes())
need(set(new['sources'])==set(old['sources'])|{ID},'only one new source')
need(all(new['sources'][k]==v for k,v in old['sources'].items()),'all previous descriptors exactly preserved')
need(all(new[k]==v for k,v in old.items() if k!='sources'),'families, compiler, holds, aliases and footwear unchanged')
item=new['sources'][ID]['items']['upper']
need(item['triangleIds']==list(range(1944)),'exact whole upper')
expected=[]
for h,restored in zip(parent['items']['upper']['hiddenTriangleIds'],geometry['coverage']['restoredIds']):
    need(set(restored)<=set(h),'R2 restored triangle envelope')
    expected.append([t for t in h if t not in set(restored)])
need(item['hiddenTriangleIds']==expected and sum(map(len,expected))==3650,'exact frozen R2 mask')
need(all(set(s)<=set(m)<=set(l) for s,m,l in zip(short['items']['upper']['hiddenTriangleIds'],expected,parent['items']['upper']['hiddenTriangleIds'])),'no hidden skin outside parent envelope')
cache=stage/'editor-verified-cache.mjs'
patch(cache,'export async function fetchOriginal(','Object.assign(assets,'+enc(files).decode()+');\nexport async function fetchOriginal(')
# Current product test is reused byte-for-byte except the import of the case
# inventory. All native assertions, error paths, geometry/seat/save/cache
# witnesses remain unchanged.
cases=[]
for i,(lower,base,indices) in enumerate([('male_casualsuit02','male_casualsuit02',5136),('male_elegantsuit01','male_elegantsuit01',7878),('male_jeans_indigo01','male_casualsuit02',5136),('male_trousers_sand01','male_elegantsuit01',7878)]):
    need(new['sources'][lower]['parts']['lower']['triangles']*3==indices,'exact lower triangle count')
    cases.append({'id':'w10-r2-'+str(i+1),'sex':'male','upper':ID,'lower':lower,'baseSource':base,'initial':'male_casualsuit02','footwear':'sneakers','indices':[5832,indices],'bodyAxes':[.5,-.4,.35] if i%2==0 else [.9,.9,.9],'seatSource':base,'failureSource':ID if i==0 else None})
golden={'sex':'male','path':gp,**files[gp],'upperIndices':5832,'coverage':entry['coverage'],'templateSource':'male_sweater01'}
casepath=ROOT/'experiments/cas-template-w10-p2b/cases.generated.mjs'
casepath.write_text("import {SOURCE_GOLDEN as oldSources,SUPPORTED_PAIR_GOLDEN,FOOTWEAR_GOLDEN,STANDING_ENDPOINTS} from '../../tests/cas-studio-wardrobe-cases.mjs';\n"+
"export {SUPPORTED_PAIR_GOLDEN,FOOTWEAR_GOLDEN,STANDING_ENDPOINTS};\n"+
"export const SOURCE_GOLDEN=Object.freeze({...oldSources,..."+enc({ID:golden}).decode()+"});\n"+
"export const WARDROBE_CASES=Object.freeze("+enc(cases).decode()+");\n"+
"export function wardrobeCase(id){const c=WARDROBE_CASES.find(x=>x.id===id);if(!c)throw Error('unknown W10 case '+id);return c;}\n")
test=ROOT/'tests/cas-studio-production-browser.mjs'
need(git_blob(test.read_bytes())=='b96b96fa7faeca0fe8e29e44065847823c538b69','exact ordinary CAS test')
patch(test,"from './cas-studio-wardrobe-cases.mjs'","from '../experiments/cas-template-w10-p2b/cases.generated.mjs'",ROOT/'tests/cas-w10-native.generated.mjs')
(out/'w10-overlay.json').write_bytes(enc({'schema':1,'scope':'diagnostic only','source':entry,'baseDescriptor':rec(old_raw),'candidateDescriptor':rec(mp.read_bytes()),'oldSourcesUnchanged':True,'holdsUnchanged':True,'geometryChanged':False,'restored':212,'addedHidden':0,'cases':cases}))
print('W10_P2B_OVERLAY_PASS',json.dumps({'sources':len(new['sources']),'cases':len(cases),'newItem':ID,'triangles':1944,'restored':212,'addedHidden':0,'descriptor':rec(mp.read_bytes())},separators=(',',':')),flush=True)
