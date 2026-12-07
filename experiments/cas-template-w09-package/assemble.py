#!/usr/bin/env python3
"""W09 immutable asset package; copy exact reviewed bytes, no manufacture or replay."""
import hashlib, json, pathlib, struct, sys, zipfile
P=pathlib.Path
ROOT=P(__file__).resolve().parents[2]
PACKAGE='cas-wardrobe-template-v4'
BODIES={'male':'64f179519c2a392695192fdc9af0dcc492969e1ec50a3f39709081547bf08c3e','female':'de980437012b0eb38ad0bfda26018a15d46ddb0b46e302b652ef628c0c1ff7f6'}
def need(ok,why):
    if not ok: raise ValueError('W09 package '+why)
def sha(b): return hashlib.sha256(b).hexdigest()
def rec(b): return {'bytes':len(b),'sha256':sha(b)}
def enc(j): return json.dumps(j,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode()
def canonical(j): return (json.dumps(j,ensure_ascii=False,sort_keys=True,indent=2,allow_nan=False)+'\n').encode()
def checked(b,n,d):
    need(rec(b)=={'bytes':n,'sha256':d},'pinned bytes '+d)
    return b
def archive(path,n,d,members):
    checked(path.read_bytes(),n,d)
    z=zipfile.ZipFile(path); names=z.namelist()
    need(len(names)==members and len(set(names))==members and z.testzip() is None,'archive inventory/CRC '+path.name)
    return z
PINS={
 'male_jeans_indigo01':(709632,'ff1061255a54cc34302d9de6c22e9b8a603f66ade2700aac3f02c0cbd06858ac',401716,'8bbe43c2604dd28b28c4804963df241741f886f1a0526628c06da2876779e474',5136,'a448f296bc5272d57e24e9f3812d9f4e58f9a0c76e289877ddd2fa4951452198','male_casualsuit02'),
 'male_trousers_sand01':(1046504,'d4875f04726e288949cefaa69acfebffe0b3ff04e34fe172f404ff01c3d8aae5',404313,'1716102eee9a3cbdfd798a2f7bbf1d71b7c2437c30e2f35dbd482e71b35082c2',7878,'44bafaed3646eb0c3b57ea35ecf8e9a1eaf9c82e4f18c3616b66fcaa2d159001','male_elegantsuit01'),
 'female_shorts_olive01':(1207076,'baba3a9ec0cf59b03eebbabc3c72e77aeb2b9cc86b545e96ee6edb14609e5893',425743,'159bbedbcf8f82decb2a40b2dbcca094972dec0f87c650255c43bec2683535cc',8892,'12b620134172bbc5fffba4c60bc0831b810f3b5a2a031ee95d426a44855bd215','female_casualsuit02'),
 'female_sport_navy01':(708640,'f0044c90f274ff2bb24646d70799eace4c80b954c857e03cdd467c9c915bb6e5',391044,'049bef2a84b44e06ca7ba7874230fdccb14473226f8064e463cb08bcdfa8ce74',5136,'33d3e66a316d1510268dc4e94afdbe4cf62d4b93cfad266e228d79f6d59bd9a4','female_sportsuit01')
}
OLD_IDS={'female_sport_graphite01','female_sport_teal01','female_top_plum01','female_top_stripe01','male_crewneck01','male_knit_grid01','male_knit_relaxed01','male_knit_sage01','male_sweater01','male_tee_navy01','male_tee_relaxed01','male_tee_stripe01'}
OLD_MASKS={"short":"e7287c888ccd3c5a9bec0a461e8676535b503d57a651a890585f99aec48be512","long":"254b569be4ff1d4903cbd27649693c8fa2c3b3d3425165ece028de80e19ab8da","casual":"2467db107786d7e5b07ae3d900cac129a45e45d9f3c94945a5dba13cf02f6809","sport":"5eedbadde93cf77e5ff0a983f363695edc02bc92afcf21c42f064ddcdd952cc8"}
def validate_garment(raw,count):
    need(len(raw)>=28 and struct.unpack_from('<III',raw)==(0x46546c67,2,len(raw)),'GLB header')
    n,kind=struct.unpack_from('<II',raw,12); need(kind==0x4e4f534a,'GLB JSON')
    j=json.loads(raw[20:20+n]);need(len(j['meshes'])==1 and len(j['meshes'][0]['primitives'])==1,'one garment primitive')
    p=j['meshes'][0]['primitives'][0]
    need(len(j['skins'])==1 and len(j['skins'][0]['joints'])==104 and len(p['targets'])==26 and len(j['meshes'][0]['extras']['targetNames'])==26,'canonical rig/morph counts')
    need(j['accessors'][p['indices']]['count']==count and j['materials'][p['material']].get('alphaMode','OPAQUE')=='OPAQUE','authored triangles/opacity')
def validate_mask(raw,id,slot,visible_sha):
    m=json.loads(raw)
    sex=id.split('_',1)[0]
    need(m['asset']==id and m['sex']==sex and m['bodySourceSHA256']==BODIES[sex] and m['axes']==[0,0,0] and m['coveragePolicy']=='template-inherited-'+slot+'-v1','canonical mask identity')
    need(sha(enc(m['indices']))==visible_sha,'exact frozen inherited visible skin')
def make_zip(out,payload):
    with zipfile.ZipFile(out,'x',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
        for name in sorted(payload):
            info=zipfile.ZipInfo(name,date_time=(2026,12,7,0,0,0))
            info.create_system=3;info.external_attr=0o100644<<16
            z.writestr(info,payload[name],compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
    with zipfile.ZipFile(out) as z:
        need(z.testzip() is None and sorted(z.namelist())==sorted(payload),'exact ZIP roundtrip')
        for n,b in payload.items():need(z.read(n)==b,'roundtrip '+n)
out=P(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
payload={}; assets={}; proof={}
prior=ROOT/'assets/cas-wardrobe-template-v3'
lock=json.loads((prior/'lock.json').read_bytes())
need(lock['release']=={'url':'https://github.com/mryandexxx-spec/lifesim-prototype/releases/download/cas-wardrobe-template-v3/cas-wardrobe-template-v3.zip','bytes':15928866,'sha256':'55089ca3e4ba74399e388f6292cffdb460d635ab98794e6be5316444743669a9'},'exact published v3 lock')
old_manifest_raw=checked((prior/'manifest.json').read_bytes(),6340,'7a5785a3745fd8c8fbe317fb0c1fe93fcb0353cd650f4dc69065c55219ef2b12')
old_manifest=json.loads(old_manifest_raw)
need(old_manifest['package']=='cas-wardrobe-template-v3' and old_manifest['license']=='CC0-1.0' and set(old_manifest['assets'])==OLD_IDS,'exact old sources')
with archive(P(sys.argv[2]),15928866,'55089ca3e4ba74399e388f6292cffdb460d635ab98794e6be5316444743669a9',27) as z:
    need(z.read('MANIFEST.json')==old_manifest_raw and set(z.namelist())==set(old_manifest['files'])|{'MANIFEST.json'},'v3 inventory')
    for n,pin in old_manifest['files'].items():checked(z.read(n),pin['bytes'],pin['sha256'])
    for id in sorted(OLD_IDS):
        gn='models/'+id+'-garment.glb';cn='coverage/'+id+'-coverage.json'
        raw=z.read(gn);cov=z.read(cn);sex=id.split('_',1)[0]
        if sex=='male':family='short' if id=='male_crewneck01' or id.startswith('male_tee_') else 'long'
        else:family='casual' if id.startswith('female_top_') else 'sport'
        validate_garment(raw,{'short':4104,'long':6792,'casual':7572,'sport':5172}[family])
        validate_mask(cov,id,'upper',OLD_MASKS[family])
        need(old_manifest['assets'][id]=={'sex':sex,'slot':'upper','bodySourceSHA256':BODIES[sex]},'v3 asset identity')
        payload.update({gn:raw,cn:cov});assets[id]=old_manifest['assets'][id]
        proof[id]={'model':rec(raw),'coverage':rec(cov),'unchangedV3':True}
with archive(P(sys.argv[3]),12301736,'a14f8c7b821a5fe5ef4602affae2ab0cff0ef70fb8c50cf1918eba61b066d0bb',77) as a, archive(P(sys.argv[4]),12050104,'56b79925b5a766e24fa05a96725091e9f62e4946f58d408993199bf106244961',73) as b:
    ma=checked(a.read('w09/manufacture.json'),5400,'bd5a9473cc1449336c3fd9aef3cbf51f66976eae776a2f2527d6c90d2f76eb88')
    need(b.read('w09/manufacture.json')==ma,'matched manufacture evidence')
    gold=checked(a.read('w09/source-goldens.json'),2559,'89bf16e15e47dd7198937403c1447dda7815bcfd07eb8987e0bc945ecb813f0e')
    need(b.read('w09/source-goldens.json')==gold,'matched goldens')
    pairs=checked(a.read('w09/pairs.json'),3558,'f4f7d5cf887a2602a23e81b49c05a9e379bdc40d68f36343165c555048e23f98')
    need(b.read('w09/pairs.json')==pairs,'matched pair inventory')
    q=json.loads(checked(a.read('w09/lower-qualification.json'),92699,'442326417b40c389e6b1956b79ec882bb76aa25f7f8dd2672b36ae22f3af856e'))
    m=json.loads(ma);g=json.loads(gold)
    need(m['oldDescriptorsUnchanged'] is True and m['holdsUnchanged'] is True and m['newHidden']==0 and m['geometryEdits']==0 and q['success'] is True,'scope receipt')
    need(q['totals']=={'newLowerSources':4,'newPairs':29,'qualifiedPairs':58,'configuredSamples':232,'negatives':102,'oldSchema':2,'newPairAssets':0,'geometryEdits':0,'newHidden':0},'structural scope')
    need(set(g)==set(m['items'])==set(PINS),'exact four lower IDs')
    names={'w09/models/'+id+suffix for id in PINS for suffix in ('-garment.glb','-coverage.json')}
    need(all({n for n in z.namelist() if n.startswith('w09/models/')}==names for z in (a,b)),'exact four artifact models')
    for id,(n,d,cn,cd,count,visible,parent) in PINS.items():
        ga='w09/models/'+id+'-garment.glb';ca='w09/models/'+id+'-coverage.json'
        raw=checked(a.read(ga),n,d);cov=checked(a.read(ca),cn,cd)
        need(b.read(ga)==raw and b.read(ca)==cov,'two independent runner builds byte-identical '+id)
        sex=id.split('_',1)[0]
        need(m['items'][id]['newHidden']==0 and m['items'][id]['parent']==parent and m['items'][id]['geometry']['exactAllRetainedAccessorBytes'] is True and m['items'][id]['geometry']['geometryEdits']==0,'exact parent geometry '+id)
        need(g[id]['baseSource']==parent and g[id]['templateSource']==parent and g[id]['lowerIndices']==count,'exact reviewed parent reference')
        validate_garment(raw,count);validate_mask(cov,id,'lower',visible)
        payload['models/'+id+'-garment.glb']=raw;payload['coverage/'+id+'-coverage.json']=cov
        assets[id]={'sex':sex,'slot':'lower','bodySourceSHA256':BODIES[sex]}
        proof[id]={'model':rec(raw),'coverage':rec(cov),'unchangedV3':False,'baseSource':parent}
licenses=P(__file__).with_name('licenses')
payload['licenses/CC0-1.0.md']=checked((licenses/'CC0-1.0.md').read_bytes(),6962,'f6089cba01cb570a24712b41ab8a586ccd3cc5ef53dc266ca50b95c288956d2c')
payload['licenses/NOTICE.md']=(licenses/'NOTICE.md').read_bytes()
need(len(payload)==34 and set(assets)==OLD_IDS|set(PINS),'sixteen runtime assets, no other files')
manifest={'schema':1,'package':PACKAGE,'license':'CC0-1.0','assets':assets,'files':{p:rec(b) for p,b in payload.items()}}
manifest_raw=canonical(manifest);payload['MANIFEST.json']=manifest_raw
zip_path=out/(PACKAGE+'.zip');make_zip(zip_path,payload)
raw=zip_path.read_bytes();lock={'schema':1,'package':PACKAGE,'release':{'url':'https://github.com/mryandexxx-spec/lifesim-prototype/releases/download/'+PACKAGE+'/'+PACKAGE+'.zip',**rec(raw)},'manifest':rec(manifest_raw),'accepted':sorted(assets)}
(out/'manifest.json').write_bytes(manifest_raw);(out/'lock.json').write_bytes(canonical(lock))
(out/'package-receipt.json').write_bytes(canonical({'schema':1,'scope':'transport only, not game release','package':PACKAGE,'archive':rec(raw),'manifest':rec(manifest_raw),'items':proof,'memberCount':len(payload),'sourceRuns':[47893714400],'sourceArtifacts':[16093231928,16093184462]}))
print('W09_PACKAGE_RECEIPT',json.dumps({'lock':lock,'items':proof},separators=(',',':')),flush=True)
