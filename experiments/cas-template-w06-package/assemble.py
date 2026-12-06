#!/usr/bin/env python3
"""Assemble the permanent W06 runtime-only asset package from exact previously verified public assets; no fitting or scene replay."""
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

need(sha(old_manifest)=='465ccd1cfc1ffe4d5dac6c2aca8555d3d10a3d2db6845a704505e86e4430c5f0','exact previously qualified W04 descriptor')
need(bodypin['sha256']=='64f179519c2a392695192fdc9af0dcc492969e1ec50a3f39709081547bf08c3e','canonical male body')
# Do not replay R4 or copy its diagnostic overlay into the product.
# Reconstruct its EXACT published-evidence body triangle sequence and change
# only the stable identifier and explicit authored-mask provenance metadata.
package='cas-wardrobe-template-v1'
runtime_ids={'long':'male_sweater01','short':'male_crewneck01'}
r4_coverage={'long':(369016,'4e5b4c9275861956beaf6b5a8cb2adb38cf0d6eb1fcbb9cca6ca5646082d7a56'),
             'short':(390463,'1a122e9a8246b4dd1b92988f426711f423050f93bd3802bc9685e4b7a83a43f0')}
def canonical_json(v):
    return (json.dumps(v,ensure_ascii=False,sort_keys=True,indent=2,allow_nan=False)+'\n').encode()
payload={}
manifest_assets={};proof={}
for k,(n,d,triangles,vertices,label) in modelpins.items():
    rid=runtime_ids[k];raw=models[k];parsed=derive.parse(raw);glb=parsed[0]
    need(len(glb['meshes'])==1 and len(glb['meshes'][0]['primitives'])==1,'one garment primitive')
    p=glb['meshes'][0]['primitives'][0];skin=glb['skins'][0]
    need(glb['accessors'][p['indices']]['count']==triangles*3 and glb['accessors'][p['attributes']['POSITION']]['count']==vertices,'exact source geometry')
    need(glb['meshes'][0]['extras']['targetNames']==f['morphNames'] and len(p['targets'])==26,'ordered morphs')
    need([glb['nodes'][i]['name'] for i in skin['joints']]==f['garmentFrame']['jointNames'] and len(skin['joints'])==104,'ordered rig')
    need(all(glb['materials'][p['material']].get('alphaMode','OPAQUE')=='OPAQUE' for p in glb['meshes'][0]['primitives']),'opaque asset')
    hidden=[a if k=='long' else sorted(set(a)-set(b)) for a,b in zip(old,restored)]
    need(sum(map(len,hidden))==g['coverage'][k+'Hidden'],'exact previously qualified upper mask')
    visible=[]
    for i,inds in enumerate(original_indices):
        excluded=set(hidden[i]);visible.append([inds[3*t+q] for t in range(len(inds)//3) if t not in excluded for q in range(3)])
    previous=copy.deepcopy(s['coverageTemplate']);previous.update(asset='w06r3_'+k,sex='male',bodySourceSHA256=bodypin['sha256'])
    previous['indices']=visible
    checked(enc(previous),*r4_coverage[k])
    coverage={'asset':rid,'sex':'male','indices':visible,'bodySourceSHA256':bodypin['sha256'],'axes':[0,0,0],'coveragePolicy':'template-inherited-upper-v1'}
    cb=enc(coverage)
    payload['models/'+rid+'-garment.glb']=raw
    payload['coverage/'+rid+'-coverage.json']=cb
    manifest_assets[rid]={'sex':'male','slot':'upper','bodySourceSHA256':bodypin['sha256']}
    proof[rid]={'model':rec(raw),'coverage':rec(cb),'triangles':triangles,'vertices':vertices,'hidden':sum(map(len,hidden)),'hiddenTriangleIdsJSONSHA256':sha(enc(hidden)),'visibleIndicesJSONSHA256':sha(enc(visible)),'R4Coverage':rec(enc(previous)),'addedHidden':0}
    need(json.loads(cb)['indices']==previous['indices'],'exact native coverage parity')
licenses=P(__file__).with_name('licenses')
payload['licenses/CC0-1.0.md']=checked((licenses/'CC0-1.0.md').read_bytes(),6962,'f6089cba01cb570a24712b41ab8a586ccd3cc5ef53dc266ca50b95c288956d2c')
payload['licenses/NOTICE.md']=(licenses/'NOTICE.md').read_bytes()
need(len(payload)==6,'runtime-only file count')
manifest={'schema':1,'package':package,'license':'CC0-1.0','assets':manifest_assets,'files':{p:rec(b) for p,b in payload.items()}}
manifest_raw=canonical_json(manifest)
payload['MANIFEST.json']=manifest_raw
zip_path=out/(package+'.zip')
# Fixed metadata and sorted file order; never include sources, diagnostics or tools.
with zipfile.ZipFile(zip_path,'x',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
    for name in sorted(payload):
        info=zipfile.ZipInfo(name,date_time=(2026,12,6,0,0,0))
        info.create_system=3;info.external_attr=0o100644<<16
        z.writestr(info,payload[name],compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
with zipfile.ZipFile(zip_path) as z:
    need(z.testzip() is None and sorted(z.namelist())==sorted(payload),'exact seven member ZIP')
    for name,b in payload.items():need(z.read(name)==b,'roundtrip '+name)
archive_raw=zip_path.read_bytes()
lock={'schema':1,'package':package,'release':{'url':'https://github.com/mryandexxx-spec/lifesim-prototype/releases/download/'+package+'/'+package+'.zip',**rec(archive_raw)},'manifest':rec(manifest_raw),'accepted':sorted(runtime_ids.values())}
(out/'manifest.json').write_bytes(manifest_raw)
(out/'lock.json').write_bytes(canonical_json(lock))
(out/'package-receipt.json').write_bytes(canonical_json({'schema':1,'scope':'transport only, not game release','package':package,'archive':rec(archive_raw),'manifest':rec(manifest_raw),'items':proof,'baseDescriptor':rec(old_manifest),'memberCount':len(payload),'sourceRuns':[47691317479,47686985469],'sourceArtifacts':[16004667679,16003506776]}))
print('W06_PACKAGE_RECEIPT',json.dumps({'lock':lock,'items':proof},separators=(',',':')),flush=True)
