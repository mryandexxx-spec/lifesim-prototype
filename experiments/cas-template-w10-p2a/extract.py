import hashlib, json, pathlib, sys, zipfile
p=pathlib.Path(sys.argv[1]);out=pathlib.Path(sys.argv[2]);raw=p.read_bytes()
def need(ok,msg):
    if not ok: raise ValueError(msg)
need(len(raw)==2257252 and hashlib.sha256(raw).hexdigest()=='b88e9515a2a5350f59ad4bf06a6f776b2aeb6bb0e62280cd34152b88fd0a8dad','exact W10 P1 archive')
with zipfile.ZipFile(p) as z:
    names=z.namelist()
    need(set(names)=={'cut-plan.json','diagnostic-mid-sleeve-NOT-RUNTIME.glb'} and len(names)==2,'exact P1 inventory')
    need(z.testzip() is None,'P1 CRC')
    plan=z.read('cut-plan.json');glb=z.read('diagnostic-mid-sleeve-NOT-RUNTIME.glb')
    j=json.loads(plan)
    need(j['status']=='TOPOLOGY_ONLY' and j['runtimeAdmission'] is False and j['retainedTriangles']==1904 and j['removedTriangles']==360,'P1 result')
    need(len(glb)==2567280 and hashlib.sha256(glb).hexdigest()=='4e915bacb9cd5bd6db46b2f6521598081b872a613dd56b792545da253b8f3a53','P1 GLB')
    out.mkdir(parents=True,exist_ok=True)
    (out/'cut-plan.json').write_bytes(plan)
    (out/'diagnostic-mid-sleeve-NOT-RUNTIME.glb').write_bytes(glb)
print('W10_P1_ARTIFACT_READBACK_PASS')

# R1 immutable rejected visual control, never admit it to production.
r1=pathlib.Path(sys.argv[3]);r1out=pathlib.Path(sys.argv[4]);raw=r1.read_bytes()
need(len(raw)==2308280 and hashlib.sha256(raw).hexdigest()=='322a55e6ee75e6582868ab3412e148471ef48004c44f70374d761b127ca3d6eb','exact R1 archive')
pins={'geometry.json':(930938,'783f90ef773896317d65471b1bd0e0f27213202a7a5bfbee6947b3bb284503f8'),'mid-sleeve.glb':(2415572,'7cb81504ec45e726062237e161487714c122284e9ec4640bcaaf303c5b55ca3d'),'mid-sleeve-coverage.json':(375248,'597ba0524afbb88447fefa525f3841d4d56ba21dee7e97d348ad5d6a0c0d59b3'),'render.json':(45964,'1104d181e8330244b66edef256e6958ac6007f1dc952e08948b2b58e264d2433')}
with zipfile.ZipFile(r1) as z:
    need(set(z.namelist())==set(pins) and len(z.namelist())==4,'exact R1 inventory')
    need(z.testzip() is None,'R1 CRC')
    r1out.mkdir(parents=True,exist_ok=True)
    for name,(size,digest) in pins.items():
        b=z.read(name)
        need(len(b)==size and hashlib.sha256(b).hexdigest()==digest,'exact R1 member '+name)
        (r1out/name).write_bytes(b)
print('W10_R1_REJECTED_CONTROL_READBACK_PASS')
