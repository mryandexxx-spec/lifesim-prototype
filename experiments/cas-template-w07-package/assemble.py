#!/usr/bin/env python3
"""W07 immutable asset package; copy exact reviewed bytes, no manufacture or replay."""
import hashlib, json, pathlib, struct, sys, zipfile
P=pathlib.Path
ROOT=P(__file__).resolve().parents[2]
PACKAGE='cas-wardrobe-template-v2'
BODY='64f179519c2a392695192fdc9af0dcc492969e1ec50a3f39709081547bf08c3e'
def need(ok,why):
    if not ok: raise ValueError('W07 package '+why)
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
 'male_tee_navy01':(614856,'1ebc5222c365cbff4bf779a0121885ab7ae33b85b8fd8bc2b483ec270bb71758',390425,'a4280ceffa3f5729c2fca43433a0f71398a4e14d3f6d484cf374fd94d697e6de',4104,'short'),
 'male_tee_stripe01':(615880,'8b019dffe89f0ee38219f3b1eeabe7b5351f27fbd665d1980da9e41b13df7be7',390427,'a35dec7d2a63f975617841783ec96290020ad02e1343d11e63299a5134cdf804',4104,'short'),
 'male_tee_relaxed01':(1158792,'98ffada1e9ca0e132848da0808bf3f04bcecb36996837641e943237344b1f805',390428,'bb750f95d771828049d1da6e1a7ec98fc2519dd3180308f17bca41f1ca2cf7b7',4104,'short'),
 'male_knit_sage01':(2545632,'e98080cb41aa8ff40e1895d2de93754bc1e861c5ffd181ccd6540963ae87d0dc',368980,'2bf830597121a9f4d3cdfabe960558dc54f9c4b9a02d0c77625e9d3b188a3b39',6792,'long'),
 'male_knit_grid01':(2545448,'9073eab5f061d073aa4b5a32655510479781e385dc5594ef31057ed01b3b85d4',368980,'c4065544d9b414bafd7c35c6f46b25cb25aadcc62295fbd18652d4c288b83929',6792,'long'),
 'male_knit_relaxed01':(3394280,'f374be8dc51c15d17ef3e84a43ca4cf16c23713a7935cdff433d2d557351363e',368983,'3648b9d1d8d14fcf3431e3174453afe9ab130c5cad7c69c33212c97bd34dfcde',6792,'long')
}
OLD_IDS={'male_crewneck01','male_sweater01'}
MASKS={'short':'e7287c888ccd3c5a9bec0a461e8676535b503d57a651a890585f99aec48be512','long':'254b569be4ff1d4903cbd27649693c8fa2c3b3d3425165ece028de80e19ab8da'}
def validate_garment(raw,count):
    need(len(raw)>=28 and struct.unpack_from('<III',raw)==(0x46546c67,2,len(raw)),'GLB header')
    n,kind=struct.unpack_from('<II',raw,12); need(kind==0x4e4f534a,'GLB JSON')
    j=json.loads(raw[20:20+n]);need(len(j['meshes'])==1 and len(j['meshes'][0]['primitives'])==1,'one garment primitive')
    p=j['meshes'][0]['primitives'][0]
    need(len(j['skins'])==1 and len(j['skins'][0]['joints'])==104 and len(p['targets'])==26 and len(j['meshes'][0]['extras']['targetNames'])==26,'canonical rig/morph counts')
    need(j['accessors'][p['indices']]['count']==count and j['materials'][p['material']].get('alphaMode','OPAQUE')=='OPAQUE','authored triangles/opacity')
def validate_mask(raw,id,family):
    m=json.loads(raw)
    need(m['asset']==id and m['sex']=='male' and m['bodySourceSHA256']==BODY and m['axes']==[0,0,0] and m['coveragePolicy']=='template-inherited-upper-v1','canonical mask identity')
    need(sha(enc(m['indices']))==MASKS[family],'exact frozen W06 visible skin')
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
prior=ROOT/'assets/cas-wardrobe-template-v1'
lock=json.loads((prior/'lock.json').read_bytes())
need(lock['release']=={'url':'https://github.com/mryandexxx-spec/lifesim-prototype/releases/download/cas-wardrobe-template-v1/cas-wardrobe-template-v1.zip','bytes':2910571,'sha256':'5e5a62408309bb755489198cb920d0dee8f8f8ad514b34f82b4f8165cdb9360d'},'exact published v1 lock')
old_manifest_raw=checked((prior/'manifest.json').read_bytes(),1369,'290b10b6e9b7fce9fbe98b7f59e81a314ef8fc00e0137050de51693c57e3dd13')
old_manifest=json.loads(old_manifest_raw)
need(set(old_manifest['assets'])==OLD_IDS,'exact old sources')
with archive(P(sys.argv[2]),2910571,'5e5a62408309bb755489198cb920d0dee8f8f8ad514b34f82b4f8165cdb9360d',7) as z:
    need(z.read('MANIFEST.json')==old_manifest_raw and set(z.namelist())==set(old_manifest['files'])|{'MANIFEST.json'},'v1 inventory')
    for n,pin in old_manifest['files'].items():checked(z.read(n),pin['bytes'],pin['sha256'])
    for id in sorted(OLD_IDS):
        gn='models/'+id+'-garment.glb';cn='coverage/'+id+'-coverage.json'
        raw=z.read(gn);cov=z.read(cn)
        validate_garment(raw,4104 if id=='male_crewneck01' else 6792)
        validate_mask(cov,id,'short' if id=='male_crewneck01' else 'long')
        payload.update({gn:raw,cn:cov});assets[id]=old_manifest['assets'][id]
        proof[id]={'model':rec(raw),'coverage':rec(cov),'unchangedV1':True}
with archive(P(sys.argv[3]),21358063,'fce86583f587d04fd250b1cfc48c6c95a665ec13caaaf1b39fbe66c3dadbb97c',98) as a, archive(P(sys.argv[4]),21341241,'0fc06c74c3a8befb7930f36e61680096b312fbc0317af82fc5350a57103eeb99',96) as b:
    ma=a.read('w07/manufacture.json')
    need(sha(ma)=='eacb9e6038778eff614da53d7b46ea40d38c033122b5eec9f652a50a4584318d' and b.read('w07/manufacture.json')==ma,'matched manufacture evidence')
    need(sha(a.read('w07/source-goldens.json'))=='a48d8c9fdfc2bf78b3ca97d75b5616ccca65b9c082ba273f12606b4581adc2ba','reviewed goldens')
    need(sha(a.read('w07/batch-qualification.json'))=='dfef7eb330ea1eb502cf3443610445f18f725a0539f2561a7173c7fc907f95e1','reviewed structural receipt')
    m=json.loads(ma);q=json.loads(a.read('w07/batch-qualification.json'))
    need(m['oldDescriptorsUnchanged'] is True and m['newHidden']==0 and q['success'] is True,'scope receipt')
    need(q['totals']['standaloneConfiguredSamples']==128 and q['totals']['qualifiedPairs']==23 and q['totals']['newPairAssets']==0,'structural scope')
    names={'w07/models/'+id+suffix for id in PINS for suffix in ('-garment.glb','-coverage.json')}
    need(all({n for n in z.namelist() if n.startswith('w07/models/')}==names for z in (a,b)),'exact six artifact models')
    for id,(n,d,cn,cd,count,family) in PINS.items():
        ga='w07/models/'+id+'-garment.glb';ca='w07/models/'+id+'-coverage.json'
        raw=checked(a.read(ga),n,d);cov=checked(a.read(ca),cn,cd)
        need(b.read(ga)==raw and b.read(ca)==cov,'two independent runner builds byte-identical '+id)
        need(m['items'][id]['newHidden']==0,'no expanded hiding '+id)
        validate_garment(raw,count);validate_mask(cov,id,family)
        payload['models/'+id+'-garment.glb']=raw;payload['coverage/'+id+'-coverage.json']=cov
        assets[id]={'sex':'male','slot':'upper','bodySourceSHA256':BODY}
        proof[id]={'model':rec(raw),'coverage':rec(cov),'unchangedV1':False}
licenses=P(__file__).with_name('licenses')
payload['licenses/CC0-1.0.md']=checked((licenses/'CC0-1.0.md').read_bytes(),6962,'f6089cba01cb570a24712b41ab8a586ccd3cc5ef53dc266ca50b95c288956d2c')
payload['licenses/NOTICE.md']=(licenses/'NOTICE.md').read_bytes()
need(len(payload)==18 and set(assets)==OLD_IDS|set(PINS),'eight runtime uppers, no other files')
manifest={'schema':1,'package':PACKAGE,'license':'CC0-1.0','assets':assets,'files':{p:rec(b) for p,b in payload.items()}}
manifest_raw=canonical(manifest);payload['MANIFEST.json']=manifest_raw
zip_path=out/(PACKAGE+'.zip');make_zip(zip_path,payload)
raw=zip_path.read_bytes();lock={'schema':1,'package':PACKAGE,'release':{'url':'https://github.com/mryandexxx-spec/lifesim-prototype/releases/download/'+PACKAGE+'/'+PACKAGE+'.zip',**rec(raw)},'manifest':rec(manifest_raw),'accepted':sorted(assets)}
(out/'manifest.json').write_bytes(manifest_raw);(out/'lock.json').write_bytes(canonical(lock))
(out/'package-receipt.json').write_bytes(canonical({'schema':1,'scope':'transport only, not game release','package':PACKAGE,'archive':rec(raw),'manifest':rec(manifest_raw),'items':proof,'memberCount':len(payload),'sourceRuns':[47781921537],'sourceArtifacts':[16044185308,16043291684]}))
print('W07_PACKAGE_RECEIPT',json.dumps({'lock':lock,'items':proof},separators=(',',':')),flush=True)
