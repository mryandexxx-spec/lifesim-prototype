#!/usr/bin/env python3
"""W10 immutable asset package; copy exact reviewed bytes, no manufacture or replay."""
import hashlib, json, pathlib, struct, sys, zipfile
P=pathlib.Path
ROOT=P(__file__).resolve().parents[2]
PACKAGE='cas-wardrobe-template-v5'
BODIES={'male':'64f179519c2a392695192fdc9af0dcc492969e1ec50a3f39709081547bf08c3e','female':'de980437012b0eb38ad0bfda26018a15d46ddb0b46e302b652ef628c0c1ff7f6'}
def need(ok,why):
    if not ok: raise ValueError('W10 package '+why)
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
OLD_IDS={'female_shorts_olive01','female_sport_graphite01','female_sport_navy01','female_sport_teal01','female_top_plum01','female_top_stripe01','male_crewneck01','male_jeans_indigo01','male_knit_grid01','male_knit_relaxed01','male_knit_sage01','male_sweater01','male_tee_navy01','male_tee_relaxed01','male_tee_stripe01','male_trousers_sand01'}
LOWERS={'female_shorts_olive01','female_sport_navy01','male_jeans_indigo01','male_trousers_sand01'}
PINS={
 'male_mid_sleeve_navy01':(2426896,'96b1312a68732fead20b67a92ae8c5040d885dc6dabef3b1f7caf0f7b2278b1c',372484,'30dce9d199bd551b691f2e8d8554028507810e55f3f7cbb8011fee833b19c863'),
 'male_mid_sleeve_cream01':(2428636,'ae61778b60d8c0e50aae16d06995a1dc9fc2c5894fcc63be58997c51fa9ea646',372485,'ca4385dfe28a20efc367aa6e5e5ca5fc21df862016e16b94e0c3a360c66f4104'),
 'male_mid_sleeve_burgundy01':(2430120,'f5eec287759640adba120ce5452e35b7e1d64c48fd6332743ea512a8fb33242e',372488,'042fe20bf39664ec028a8c5abd3109c7e199d127d8eb83b722b6a455d8005698')
}
VISIBLE='7fbd3ecd5bbc372ae2d95fa5ac14f752ee497175edd849e79855835d3f8ff204'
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
            info=zipfile.ZipInfo(name,date_time=(2026,12,8,0,0,0))
            info.create_system=3;info.external_attr=0o100644<<16
            z.writestr(info,payload[name],compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
    with zipfile.ZipFile(out) as z:
        need(z.testzip() is None and sorted(z.namelist())==sorted(payload),'exact ZIP roundtrip')
        for n,b in payload.items():need(z.read(n)==b,'roundtrip '+n)
out=P(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
payload={};assets={};proof={}
prior=ROOT/'assets/cas-wardrobe-template-v4'
old_lock=json.loads((prior/'lock.json').read_bytes())
need(old_lock['release']=={'url':'https://github.com/mryandexxx-spec/lifesim-prototype/releases/download/cas-wardrobe-template-v4/cas-wardrobe-template-v4.zip','bytes':19341021,'sha256':'6f736d9c81ccc2823d5e930b2844d7ff01daa661173ce3794b98b929b2883012'},'exact published v4 lock')
old_manifest_raw=checked((prior/'manifest.json').read_bytes(),8351,'ff957792c70701953b26c531a2bf90f8296a59b0773c02b038c90e66a016cd7c')
old_manifest=json.loads(old_manifest_raw)
need(old_manifest['package']=='cas-wardrobe-template-v4' and old_manifest['license']=='CC0-1.0' and set(old_manifest['assets'])==OLD_IDS,'exact prior sources')
with archive(P(sys.argv[2]),19341021,'6f736d9c81ccc2823d5e930b2844d7ff01daa661173ce3794b98b929b2883012',35) as z:
    need(z.read('MANIFEST.json')==old_manifest_raw and set(z.namelist())==set(old_manifest['files'])|{'MANIFEST.json'},'v4 inventory')
    for n,pin in old_manifest['files'].items():checked(z.read(n),pin['bytes'],pin['sha256'])
    for id in sorted(OLD_IDS):
        gn='models/'+id+'-garment.glb';cn='coverage/'+id+'-coverage.json'
        raw=z.read(gn);cov=z.read(cn);sex=id.split('_',1)[0];slot='lower' if id in LOWERS else 'upper'
        need(old_manifest['assets'][id]=={'sex':sex,'slot':slot,'bodySourceSHA256':BODIES[sex]},'v4 asset identity')
        payload.update({gn:raw,cn:cov});assets[id]=old_manifest['assets'][id]
        proof[id]={'model':rec(raw),'coverage':rec(cov),'unchangedV4':True}
    payload['licenses/CC0-1.0.md']=checked(z.read('licenses/CC0-1.0.md'),6962,'f6089cba01cb570a24712b41ab8a586ccd3cc5ef53dc266ca50b95c288956d2c')
    old_notice=z.read('licenses/NOTICE.md')
with archive(P(sys.argv[3]),6837409,'0682a87fe8949747f192c84b463c5564bd7dd99e18d170b0833a46746dfbdb7a',9) as z:
    names={'models/'+id+suffix for id in PINS for suffix in ('-garment.glb','-coverage.json')}
    need(set(z.namelist())==names|{'manufacture.json','qualification.json','render.json'},'exact reviewed payload inventory')
    m=json.loads(checked(z.read('manufacture.json'),4469,'cb81a5e9266f2d9e3f6c8cb23ab73b597001711850e422a00098148511de5bb6'))
    q=json.loads(checked(z.read('qualification.json'),13456,'4061ba455839d4052556e6a7f28aa415c5f79d5faabc67e85f6dcead72dc4114'))
    r=json.loads(checked(z.read('render.json'),30880,'53bb4ac12acb9ceb8825c90a7a715834099fc493fe91d4d0fe319d8a67976404'))
    need(m['priorSourcesUnchanged'] is True and m['holdsUnchanged'] is True and set(m['releaseCandidates'])==set(PINS),'manufacture scope')
    need(q['configured']==64 and q['newConfigured']==48 and q['sparseWitnesses']==1280 and q['geometryParity'] is True and len(q['rows'])==64 and len(r['records'])==80,'exact qualification scope')
    for id,(n,d,cn,cd) in PINS.items():
        gn='models/'+id+'-garment.glb';cname='coverage/'+id+'-coverage.json'
        raw=checked(z.read(gn),n,d);cov=checked(z.read('models/'+id+'-coverage.json'),cn,cd)
        e=m['entries'][id];report=m['reports'][id]
        need(e['sex']=='male' and e['templateSource']=='male_sweater01' and e['coveragePolicy']=='template-inherited-upper-v1' and e['parts']['upper']['triangles']==1944,'exact admitted template contract')
        need(report['model']==rec(raw) and report['coverage']==rec(cov) and report['exactAccessorBytes']==59 and report['geometryEdits']==0 and report['hidden']==3650 and report['addedHidden']==0,'exact reviewed model receipt')
        validate_garment(raw,5832);validate_mask(cov,id,'upper',VISIBLE)
        payload[gn]=raw;payload[cname]=cov
        assets[id]={'sex':'male','slot':'upper','bodySourceSHA256':BODIES['male']}
        proof[id]={'model':rec(raw),'coverage':rec(cov),'unchangedV4':False,'templateSource':'male_sweater01'}
payload['licenses/NOTICE.md']=old_notice.rstrip(b'\n')+b'\n\n'+P(__file__).with_name('NOTICE-ADDITION.md').read_bytes()
need(len(payload)==40 and set(assets)==OLD_IDS|set(PINS),'exact nineteen runtime assets')
manifest={'schema':1,'package':PACKAGE,'license':'CC0-1.0','assets':assets,'files':{p:rec(b) for p,b in payload.items()}}
manifest_raw=canonical(manifest);payload['MANIFEST.json']=manifest_raw
zip_path=out/(PACKAGE+'.zip');make_zip(zip_path,payload)
raw=zip_path.read_bytes()
need(len(raw)<=27_000_000,'bounded cumulative archive')
lock={'schema':1,'package':PACKAGE,'release':{'url':'https://github.com/mryandexxx-spec/lifesim-prototype/releases/download/'+PACKAGE+'/'+PACKAGE+'.zip',**rec(raw)},'manifest':rec(manifest_raw),'accepted':sorted(assets)}
(out/'manifest.json').write_bytes(manifest_raw);(out/'lock.json').write_bytes(canonical(lock))
(out/'package-receipt.json').write_bytes(canonical({'schema':1,'scope':'transport only, not game release','package':PACKAGE,'archive':rec(raw),'manifest':rec(manifest_raw),'items':proof,'memberCount':len(payload),'sourceRuns':[48026733230,48029372497,48039067955],'sourceArtifacts':[16158361211]}))
print('W10_PACKAGE_RECEIPT',json.dumps({'lock':lock,'items':proof},separators=(',',':')),flush=True)
