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
