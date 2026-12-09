"""Data-only admission experiment in a disposable, already staged QA tree.
Only the visual catalog, retail catalog and geometry pins may differ. All
motion/actor/game modules and their staged copies are hashed and frozen.
"""
import copy, hashlib, json, os, pathlib, shutil, subprocess
P=pathlib.Path
root=P(__file__).resolve().parents[1]
out=P('evidence');out.mkdir(exist_ok=True)
allowed={'src/meshy-room-v3-data.js','src/furniture-products.js','src/cook-workspace-profile.mjs'}
def manifest(folder):
 return {p.relative_to(folder).as_posix():hashlib.sha256(p.read_bytes()).hexdigest()
  for p in (folder/'src').rglob('*') if p.is_file() and p.suffix in ('.js','.mjs')}
before=manifest(root);site_before=manifest(root/'site')
assert len(before)>300 and len(site_before)>300
assert all(before[k]==v for k,v in site_before.items()),'staged source differs before experiment'
temp=root/'qa-ready03-control'
subprocess.run(['node',str(root/'tests/ready03-cooking-control.mjs'),str(temp)],check=True)
control=json.loads((temp/'control.json').read_text());spec=control['spec'];sku=spec['sku']
assert control['triangles']==60 and control['vertices']==120 and spec['bytes']<10000
asset=root/'assets/furniture/meshy-room-v3'/spec['assetFile']
assert not asset.exists();shutil.copyfile(temp/spec['assetFile'],asset)
assert hashlib.sha256(asset.read_bytes()).hexdigest()==spec['sha256']
replacements={
 'src/meshy-room-v3-data.js':('Object.freeze([','Object.freeze(['+json.dumps(spec,separators=(',',':'))+','),
 'src/furniture-products.js':('const offered=[','const offered=[\n  '+json.dumps({'itemId':sku,'prefabId':'stove','price':650,'name':'READY-03 QA control','typeCategoryId':'type.kitchen.stoves','modelKey':sku},separators=(',',':'))+','),
 'src/cook-workspace-profile.mjs':('Object.freeze({\n',"Object.freeze({\n '"+spec['sha256']+"':Object.freeze("+json.dumps({'assetFile':spec['assetFile'],'bytes':spec['bytes']},separators=(',',':'))+"),\n")
}
for path,(old,new) in replacements.items():
 p=root/path;s=p.read_text();assert s.count(old)==1,(path,'unambiguous data insertion required')
 (out/('before-'+p.name)).write_text(s);p.write_text(s.replace(old,new,1));shutil.copyfile(p,root/'site'/path)
 (out/('after-'+p.name)).write_bytes(p.read_bytes())
after=manifest(root);site_after=manifest(root/'site')
changed={k for k in before if before[k]!=after[k]}
site_changed={k for k in site_before if site_before[k]!=site_after[k]}
assert changed==site_changed==allowed and set(before)==set(after) and set(site_before)==set(site_after),(changed,site_changed)
assert all(after[k]==v for k,v in site_after.items())
seed_file=P('seed-copper.json');seed=json.loads(seed_file.read_text())
assert len(seed['cases'])==7 and [c['sku'] for c in seed['cases']]==['stove.copper']*4+['stove.modern']*3
baseline=copy.deepcopy(seed['cases'])
for c in baseline[:4]:
 control_case=copy.deepcopy(c);control_case['sku']=sku
 items=control_case['root']['world']['furniture']['instances']
 targets=[x for x in items if x['instanceId']==c['stove']];assert len(targets)==1
 assert targets[0]['itemDefinitionId']=='stove.copper';targets[0]['itemDefinitionId']=sku
 seed['cases'].append(control_case)
assert seed['cases'][:7]==baseline,'existing seven fixture states changed'
seed_file.write_text(json.dumps(seed))
profile={'sku':sku,'triangles':control['triangles'],'requiredNode':'geometry_0','prefix':'control','caseCount':4,'contact':'exact-bottom'}
P('ready03-profile.json').write_text(json.dumps(profile))
actor=os.environ['COOKING_ACTOR'];assert actor in ('alex','mira','resident_3','resident_4')
selected=[c['sku']+'/'+c['id']+'/'+str(c['yaw']) for c in seed['cases'] if c['id']==actor]
assert len(selected)==(2 if actor=='alex' else 3)
P('ready03-selector.txt').write_text(','.join(selected))
receipt={'status':'PASS','commit':os.environ.get('GITHUB_SHA'),'actor':actor,'contract':'food.cook.workspace.v1','control':control,
 'changes':sorted(changed),'sourceModuleCount':len(before),'stagedModuleCount':len(site_before),'sourceBefore':before,'sourceAfter':after,
 'stagedBefore':site_before,'stagedAfter':site_after,'originalSevenSeedsUnchanged':True,'selectedCases':selected,
 'controlSeedChange':'copy native held state; change only target furniture itemDefinitionId; no actor/action/pose writes',
 'productionCatalogAdmitted':False,'fullSkinnedMeshCollisionProof':False}
(out/'ready03-data-only.json').write_text(json.dumps(receipt,indent=2))
shutil.copyfile(asset,out/asset.name)
print('READY03_DATA_ONLY PASS',json.dumps({k:receipt[k] for k in ('actor','changes','sourceModuleCount','stagedModuleCount','selectedCases')}),flush=True)
