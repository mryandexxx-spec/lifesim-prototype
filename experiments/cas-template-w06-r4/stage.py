#!/usr/bin/env python3
"""Overlay immutable R3.1 tops in a disposable QA checkout after stock W04 staging.
No garment fitting, no new geometry, no production source or publication writes.
"""
import copy, hashlib, importlib.util, json, pathlib, sys, zipfile
P=pathlib.Path
ROOT=P(__file__).resolve().parents[2]
def need(ok,why):
    if not ok: raise ValueError('W06 R4 '+why)
def sha(b): return hashlib.sha256(b).hexdigest()
def rec(b): return {'bytes':len(b),'sha256':sha(b)}
def enc(j): return json.dumps(j,ensure_ascii=False,separators=(',',':')).encode()
def checked(b,n,d):
    need(len(b)==n and sha(b)==d,'pinned bytes '+d)
    return b
def archive(path,n,d,members):
    checked(path.read_bytes(),n,d)
    z=zipfile.ZipFile(path)
    need(len(z.namelist())==members and len(set(z.namelist()))==members and z.testzip() is None,'archive inventory/CRC '+path.name)
    return z
stage=P(sys.argv[1]).resolve();out=P(sys.argv[2]).resolve();out.mkdir(parents=True,exist_ok=True)
with archive(P(sys.argv[3]),3191580,'aad48064a140497ef1cff62e6e280ece25e97d6af1cc891f2ebb602e0ab2a14d',5) as z,archive(P(sys.argv[4]),17022334,'dc35de3f4d4972f4654dbab4da59908f3eb606f9785cb3e622949498e07a6f49',151) as r2:
    need(set(z.namelist())=={'corrected-long.glb','corrected-short.glb','geometry.json','render.json','template-crewneck.glb'},'R3 exact member names')
    g=json.loads(checked(z.read('geometry.json'),1390668,'4b3060098d10b074d9909c8b85a2d1aed24ff38b40a4f120d2c16aad2f7956c9'))
    h=json.loads(checked(r2.read('geometry.json'),718929,'9d47399a884b8a1e66f7a36f41faf8c5a431007a849436da744dec825887e95c'))
    need(g['schema']==3 and h['schema']==2,'source schemas')
    need(g['coverage']['waistRestored']==0 and g['coverage']['addedHidden']==0 and h['coverage']['addedHidden']==0,'no newly hidden body')
    need(g['coverage']['longHidden']==3862 and g['coverage']['shortHidden']==2534 and h['coverage']['restored']==1328,'approved upper coverage')
    need(all(not x for x in g['coverage']['waistRestoredIds']),'no additional waist change')
    modelpins={
        'long':(2544272,'b6deaf302ea8f3570cd1ada466fff6ed51acd0c9ef60f9f9e888253323111e9a',2264,1288,'Свитер R3'),
        'short':(614812,'514c53c3aa2276ff099cabc2f9aec2c78baae2c9f2ec8fa750e44b2ced96b15c',1368,818,'Футболка R3')
    }
    models={k:checked(z.read('corrected-'+k+'.glb'),v[0],v[1]) for k,v in modelpins.items()}
    for k,(n,d,t,v,label) in modelpins.items():
        need(all(g['fixed'][k][a]==b for a,b in dict(bytes=n,sha256=d,triangles=t,vertices=v).items()),'R3 model receipt '+k)

mp=stage/'wardrobe-items.json';old_manifest=mp.read_bytes();m=json.loads(old_manifest)
need(m['schema']==1 and len(m['sources'])==4,'exact W04 sources before overlay')
original=copy.deepcopy(m)
s=m['sources']['male_casualsuit02'];f=m['families']['male'];bodypin=f['body']
need(s['garment']['sha256']==h['source']['sha256']==g['source']['sha256']=='886282b3d53bdad5eb781e6ca59148f5a37c6fbf41977b44bed06120fb52fdcf','same template')
spec=importlib.util.spec_from_file_location('derive',ROOT/'scripts/cas-wardrobe-derive.py')
derive=importlib.util.module_from_spec(spec);spec.loader.exec_module(derive)
body=derive.parse(checked((stage/bodypin['path']).read_bytes(),bodypin['bytes'],bodypin['sha256']))
primitives=body[0]['meshes'][0]['primitives']
original_indices=[list(derive.dense(body,p['indices'])) for p in primitives]
old=s['items']['upper']['hiddenTriangleIds'];restored=h['coverage']['restoredIds']
need(len(old)==len(restored)==len(original_indices),'coverage primitives')
need(sum(map(len,old))==3862 and sum(map(len,restored))==1328,'exact old/restore count')
for i,(hidden,removed,indices) in enumerate(zip(old,restored,original_indices)):
    need(hidden==sorted(set(hidden)) and removed==sorted(set(removed)) and set(removed)<=set(hidden),'valid existing hidden IDs')
    need(len(indices)==3*f['bodyTriangleCounts'][i] and all(0<=t<len(indices)//3 for t in hidden),'canonical triangle IDs')
    for lower in ('male_casualsuit02','male_elegantsuit01'):
        need(not (set(removed)&set(m['sources'][lower]['items']['lower']['hiddenTriangleIds'][i])),'no lower arm hiding')
assets={};catalog={};receipts={}
for k,(n,d,triangles,vertices,label) in modelpins.items():
    id='w06r3_'+k;raw=models[k];parsed=derive.parse(raw);glb=parsed[0]
    need(len(glb['meshes'])==1 and len(glb['meshes'][0]['primitives'])==1,'one garment primitive')
    p=glb['meshes'][0]['primitives'][0];skin=glb['skins'][0]
    need(glb['accessors'][p['indices']]['count']==triangles*3 and glb['accessors'][p['attributes']['POSITION']]['count']==vertices,'exact source geometry')
    need(glb['meshes'][0]['extras']['targetNames']==f['morphNames'] and len(p['targets'])==26,'ordered morphs')
    need([glb['nodes'][i]['name'] for i in skin['joints']]==f['garmentFrame']['jointNames'],'ordered rig')
    need(len(skin['joints'])==104,'104 bones')
    hidden=[a if k=='long' else sorted(set(a)-set(b)) for a,b in zip(old,restored)]
    need(sum(map(len,hidden))==g['coverage'][k+'Hidden'],'exact upper mask count')
    cov=copy.deepcopy(s['coverageTemplate']);cov.update(asset=id,sex='male',bodySourceSHA256=bodypin['sha256'])
    visible=[]
    for i,inds in enumerate(original_indices):
        excluded=set(hidden[i]);visible.append([inds[3*t+q] for t in range(len(inds)//3) if t not in excluded for q in range(3)])
    cov['indices']=visible
    garment_path='i2/'+id+'-opaque.glb';cov_path='i2/'+id+'-coverage.json'
    for name,b in [(garment_path,raw),(cov_path,enc(cov))]:
        dest=stage/name;need(not dest.exists(),'do not overwrite originals');dest.write_bytes(b);assets[name]=rec(b)
    item={'slot':'upper','source':id,'bodyFamily':s['bodyFamily'],'interface':s['interface'],'triangleIds':list(range(triangles)),'hiddenTriangleIds':hidden}
    item['fingerprint']=sha(enc(item))
    entry={'sex':'male','bodyFamily':s['bodyFamily'],'interface':s['interface'],'garment':{'path':garment_path,**assets[garment_path]},'coverage':{'path':cov_path,**assets[cov_path]},'parts':{'upper':{'label':label,'triangles':triangles}}}
    catalog[id]=entry
    m['sources'][id]={**entry,'bodySourceSHA256':bodypin['sha256'],'coverageTemplate':{a:b for a,b in cov.items() if a!='indices'},'sourceTriangleCount':triangles,'items':{'upper':item}}
    receipts[id]={'garment':entry['garment'],'coverage':entry['coverage'],'hidden':sum(map(len,hidden))}
need(all(m['sources'][k]==v for k,v in original['sources'].items()),'unchanged original descriptors')
need(all(m[k]==v for k,v in original.items() if k not in ('sources','compositionVersion')),'unchanged families/holds/legacy/footwear')
m['compositionVersion']=sha(enc({'original':original['compositionVersion'],'W06R4':receipts}))
raw=enc(m);need(len(raw)<2*1024*1024,'manifest budget');mp.write_bytes(raw);assets['wardrobe-items.json']=rec(raw)
cache=stage/'editor-verified-cache.mjs';source=cache.read_text();anchor='export async function fetchOriginal('
need(source.count(anchor)==1,'verified cache insertion')
cache.write_text(source.replace(anchor,'Object.assign(assets,'+enc(assets).decode()+');\n'+anchor,1))
# Only the disposable runner checkout is changed after base staging.
# The same catalog is read by the test's native save reader and the QA site.
p=ROOT/'src/cas-wardrobe-catalog.mjs';source=p.read_text();anchor=' sources:{\n'
need(source.count(anchor)==1 and 'w06r3_long' not in source,'catalog insertion')
p.write_text(source.replace(anchor,anchor+''.join('  '+id+':'+enc(v).decode()+',\n' for id,v in catalog.items()),1))
report={'schema':1,'scope':'unpublished diagnostic overlay only','originalManifest':rec(old_manifest),'diagnosticManifest':assets['wardrobe-items.json'],'items':receipts,'geometryReportSHA256':'4b3060098d10b074d9909c8b85a2d1aed24ff38b40a4f120d2c16aad2f7956c9','R2CoverageReportSHA256':'9d47399a884b8a1e66f7a36f41faf8c5a431007a849436da744dec825887e95c','originalSourcesUnchanged':True,'newHidden':0}
(out/'w06-r4-overlay.json').write_bytes(enc(report))
print('W06_R4_PINNED_OVERLAY',json.dumps(report,ensure_ascii=False),flush=True)
