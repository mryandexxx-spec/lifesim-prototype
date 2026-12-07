#!/usr/bin/env python3
"""W08 immutable asset package; copy exact reviewed bytes, no manufacture or replay."""
import hashlib, json, pathlib, struct, sys, zipfile
P=pathlib.Path
ROOT=P(__file__).resolve().parents[2]
PACKAGE='cas-wardrobe-template-v3'
BODIES={'male':'64f179519c2a392695192fdc9af0dcc492969e1ec50a3f39709081547bf08c3e','female':'de980437012b0eb38ad0bfda26018a15d46ddb0b46e302b652ef628c0c1ff7f6'}
def need(ok,why):
    if not ok: raise ValueError('W08 package '+why)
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
 'female_top_plum01':(1040868,'8b25f4275b6f0c9d698f5be6ff85bdec49f4364e70b357872c259204b580a600',392407,'e5b3b5dd738c31a5d9832c69efb3f8c23e8f506a5a36f8f1816843ba3e6e5f0f',7572,'casual'),
 'female_top_stripe01':(1041892,'d511a19c8483b2bc2cfb184a1171a8b13898aedd3343139df6cefe2171a856c5',392409,'ef78902f61bec885a02dedb4606f1b73a902e5d1ba2e5f39b8cf7b76ae01fab0',7572,'casual'),
 'female_sport_teal01':(747352,'0401a5341badac3091f3cc69a1b9063e9469f6b906b5742e78586e4f8594dd5b',411929,'de35cbbcdaa8a13898ae5dac5557570bff19b3383fd95ed313a94843f44931fe',5172,'sport'),
 'female_sport_graphite01':(748512,'96d4c08ecedd508eaab6044babaf60d922c543c64a652fb4889cbac72d007ae6',411933,'46c099de5c846bd22db92a26056ee458a37b10ca4a0bbac9b3a286a344aa9007',5172,'sport')
}
OLD_IDS={'male_crewneck01','male_sweater01','male_tee_navy01','male_tee_stripe01','male_tee_relaxed01','male_knit_sage01','male_knit_grid01','male_knit_relaxed01'}
MASKS={'short':'e7287c888ccd3c5a9bec0a461e8676535b503d57a651a890585f99aec48be512','long':'254b569be4ff1d4903cbd27649693c8fa2c3b3d3425165ece028de80e19ab8da','casual':'2467db107786d7e5b07ae3d900cac129a45e45d9f3c94945a5dba13cf02f6809','sport':'5eedbadde93cf77e5ff0a983f363695edc02bc92afcf21c42f064ddcdd952cc8'}
def validate_garment(raw,count):
    need(len(raw)>=28 and struct.unpack_from('<III',raw)==(0x46546c67,2,len(raw)),'GLB header')
    n,kind=struct.unpack_from('<II',raw,12); need(kind==0x4e4f534a,'GLB JSON')
    j=json.loads(raw[20:20+n]);need(len(j['meshes'])==1 and len(j['meshes'][0]['primitives'])==1,'one garment primitive')
    p=j['meshes'][0]['primitives'][0]
    need(len(j['skins'])==1 and len(j['skins'][0]['joints'])==104 and len(p['targets'])==26 and len(j['meshes'][0]['extras']['targetNames'])==26,'canonical rig/morph counts')
    need(j['accessors'][p['indices']]['count']==count and j['materials'][p['material']].get('alphaMode','OPAQUE')=='OPAQUE','authored triangles/opacity')
def validate_mask(raw,id,family):
    m=json.loads(raw)
    sex=id.split('_',1)[0]
    need(m['asset']==id and m['sex']==sex and m['bodySourceSHA256']==BODIES[sex] and m['axes']==[0,0,0] and m['coveragePolicy']=='template-inherited-upper-v1','canonical mask identity')
    need(sha(enc(m['indices']))==MASKS[family],'exact frozen inherited visible skin')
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
prior=ROOT/'assets/cas-wardrobe-template-v2'
lock=json.loads((prior/'lock.json').read_bytes())
need(lock['release']=={'url':'https://github.com/mryandexxx-spec/lifesim-prototype/releases/download/cas-wardrobe-template-v2/cas-wardrobe-template-v2.zip','bytes':12634193,'sha256':'c48d2ecd701161c48bae72d25e3dd1df401af63d630068eaac7692d6456b9f4c'},'exact published v2 lock')
old_manifest_raw=checked((prior/'manifest.json').read_bytes(),4328,'ff490dc8653acb71bf967aa6c433209c5e3634a4b9f4b209a24017bbd645186c')
old_manifest=json.loads(old_manifest_raw)
need(set(old_manifest['assets'])==OLD_IDS,'exact old sources')
with archive(P(sys.argv[2]),12634193,'c48d2ecd701161c48bae72d25e3dd1df401af63d630068eaac7692d6456b9f4c',19) as z:
    need(z.read('MANIFEST.json')==old_manifest_raw and set(z.namelist())==set(old_manifest['files'])|{'MANIFEST.json'},'v2 inventory')
    for n,pin in old_manifest['files'].items():checked(z.read(n),pin['bytes'],pin['sha256'])
    for id in sorted(OLD_IDS):
        gn='models/'+id+'-garment.glb';cn='coverage/'+id+'-coverage.json'
        raw=z.read(gn);cov=z.read(cn)
        short=id=='male_crewneck01' or id.startswith('male_tee_')
        validate_garment(raw,4104 if short else 6792)
        validate_mask(cov,id,'short' if short else 'long')
        need(old_manifest['assets'][id]=={'sex':'male','slot':'upper','bodySourceSHA256':BODIES['male']},'v2 asset identity')
        payload.update({gn:raw,cn:cov});assets[id]=old_manifest['assets'][id]
        proof[id]={'model':rec(raw),'coverage':rec(cov),'unchangedV2':True}
with archive(P(sys.argv[3]),9234799,'5f38c89a4ba0dcbe4a9e62ec93ea1f7299e6ab88e2c2059c65c32601c74f72b8',56) as a, archive(P(sys.argv[4]),14791505,'4c1ebf2581b3109c661d4ee4c41226ed98d83cd53827634ff66583b59f1ba1d8',93) as b:
    ma=a.read('w08/manufacture.json')
    need(sha(ma)=='01161049a247d55366722e2355be381edc99b091e644521e0f338fe30ea4ce80' and b.read('w08/manufacture.json')==ma,'matched manufacture evidence')
    need(sha(a.read('w08/source-goldens.json'))=='afff929fd4ddd1ee7ecd26f85e08b7e15b6a304c18817a8095613739b860b266','reviewed goldens')
    need(sha(a.read('w08/batch-qualification.json'))=='e758048ee7bc18ea1058dae066cf4fd0e2ffc5db0055c62be1407b53b40048b9','reviewed structural receipt')
    m=json.loads(ma);q=json.loads(a.read('w08/batch-qualification.json'))
    need(m['oldDescriptorsUnchanged'] is True and m['newHidden']==0 and m['geometryEdits']==0 and q['success'] is True,'scope receipt')
    need(q['totals']['standaloneConfiguredSamples']==176 and q['totals']['qualifiedPairs']==29 and q['totals']['newPairAssets']==0,'structural scope')
    names={'w08/models/'+id+suffix for id in PINS for suffix in ('-garment.glb','-coverage.json')}
    need(all({n for n in z.namelist() if n.startswith('w08/models/')}==names for z in (a,b)),'exact four artifact models')
    for id,(n,d,cn,cd,count,family) in PINS.items():
        ga='w08/models/'+id+'-garment.glb';ca='w08/models/'+id+'-coverage.json'
        raw=checked(a.read(ga),n,d);cov=checked(a.read(ca),cn,cd)
        need(b.read(ga)==raw and b.read(ca)==cov,'two independent runner builds byte-identical '+id)
        need(m['items'][id]['newHidden']==0,'no expanded hiding '+id)
        validate_garment(raw,count);validate_mask(cov,id,family)
        payload['models/'+id+'-garment.glb']=raw;payload['coverage/'+id+'-coverage.json']=cov
        assets[id]={'sex':'female','slot':'upper','bodySourceSHA256':BODIES['female']}
        proof[id]={'model':rec(raw),'coverage':rec(cov),'unchangedV2':False}
licenses=P(__file__).with_name('licenses')
payload['licenses/CC0-1.0.md']=checked((licenses/'CC0-1.0.md').read_bytes(),6962,'f6089cba01cb570a24712b41ab8a586ccd3cc5ef53dc266ca50b95c288956d2c')
payload['licenses/NOTICE.md']=(licenses/'NOTICE.md').read_bytes()
need(len(payload)==26 and set(assets)==OLD_IDS|set(PINS),'twelve runtime uppers, no other files')
manifest={'schema':1,'package':PACKAGE,'license':'CC0-1.0','assets':assets,'files':{p:rec(b) for p,b in payload.items()}}
manifest_raw=canonical(manifest);payload['MANIFEST.json']=manifest_raw
zip_path=out/(PACKAGE+'.zip');make_zip(zip_path,payload)
raw=zip_path.read_bytes();lock={'schema':1,'package':PACKAGE,'release':{'url':'https://github.com/mryandexxx-spec/lifesim-prototype/releases/download/'+PACKAGE+'/'+PACKAGE+'.zip',**rec(raw)},'manifest':rec(manifest_raw),'accepted':sorted(assets)}
(out/'manifest.json').write_bytes(manifest_raw);(out/'lock.json').write_bytes(canonical(lock))
(out/'package-receipt.json').write_bytes(canonical({'schema':1,'scope':'transport only, not game release','package':PACKAGE,'archive':rec(raw),'manifest':rec(manifest_raw),'items':proof,'memberCount':len(payload),'sourceRuns':[47805933563],'sourceArtifacts':[16054615048,16054301223]}))
print('W08_PACKAGE_RECEIPT',json.dumps({'lock':lock,'items':proof},separators=(',',':')),flush=True)
