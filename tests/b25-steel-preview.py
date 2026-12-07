"""Disposable Q-S1 native data overlay. Never merge this diagnostic.
All original runtime consumers remain byte-identical; only asset admission data changes.
"""
import hashlib, json, pathlib, shutil, subprocess
P=pathlib.Path
ROOT=P(__file__).resolve().parents[1]
def sha(b):return hashlib.sha256(b).hexdigest()
def blob(b):return hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()
def read(path,expected):
 b=path.read_bytes()
 assert blob(b)==expected,(path,blob(b))
 return b.decode()
# Pin the original aggregate, not the immediately preceding diagnostic revision.
BASE='fdcd29baec62a1b7df2c73450f75ac1b3879c047'
subprocess.run(['git','merge-base','--is-ancestor',BASE,'HEAD'],cwd=ROOT,check=True)
expected_paths=set([".github/workflows/b25-steel-preview.yml","tests/b25-steel-geometry.mjs","tests/b25-steel-preview.py","tests/b25-steel-thumbnail.py","tests/fixtures/sink.steel.q-s1-2348a4ee.NOTICE.txt","tests/fixtures/sink.steel.q-s1-2348a4ee.glb"])
committed_paths=set(subprocess.check_output(['git','diff','--name-only',BASE,'HEAD'],cwd=ROOT,text=True).splitlines())
assert committed_paths==expected_paths,committed_paths
assert not subprocess.check_output(['git','diff','--name-only',BASE,'HEAD','--','src','assets'],cwd=ROOT,text=True).strip()
print('B25_EXACT_DIAGNOSTIC_BASE_PASS',BASE,flush=True)
src=ROOT/'src'
fixtures=ROOT/'tests/fixtures'
asset=fixtures/'sink.steel.q-s1-2348a4ee.glb'
notice=fixtures/'sink.steel.q-s1-2348a4ee.NOTICE.txt'
thumb=ROOT.parent/'evidence/sink.steel.q-s1-2348a4ee.png'
assert sha(asset.read_bytes())=='2348a4ee9a11007dca5cced777c45a8c1565609e34082edbbbc0100e8cd08694' and asset.stat().st_size==35168
assert '2348a4ee9a11007dca5cced777c45a8c1565609e34082edbbbc0100e8cd08694' in notice.read_text()
receipt=json.loads((thumb.parent/'thumbnail-receipt.json').read_text())
assert receipt['modelSha256']=='2348a4ee9a11007dca5cced777c45a8c1565609e34082edbbbc0100e8cd08694' and receipt['sha256']==sha(thumb.read_bytes()) and (receipt['width'],receipt['height'])==(300,225)
dest=ROOT/'assets/furniture/meshy-room-v3'
assert sha((dest/'sink.steel.glb').read_bytes())=='1c746df92945965314c16f68c255a561890cfc24f191185074aab2a9436d8968'
for a,b in [(asset,dest/asset.name),(notice,dest/notice.name),(thumb,dest/'thumbnails'/thumb.name)]:
 assert not b.exists(),b
 shutil.copyfile(a,b)
data=src/'meshy-room-v3-data.js'
old=read(data,'de55561ea17d58f164f5c7e9da8b507895f90ec8')
entry="{\"sku\":\"sink.steel\",\"prefabId\":\"sink\",\"height\":1.05,\"rotationY\":180,\"orientation\":\"upright\",\"mount\":\"floor\",\"bounds\":{\"min\":[-0.5,-0.3423120081424713,-0.29061201214790344],\"max\":[0.5,0.3373579978942871,0.29576998949050903]},\"bytes\":270888,\"sha256\":\"1c746df92945965314c16f68c255a561890cfc24f191185074aab2a9436d8968\"}"
new="{\"sku\":\"sink.steel\",\"prefabId\":\"sink\",\"height\":1.4058139324188232,\"rotationY\":0,\"orientation\":\"upright\",\"mount\":\"floor\",\"bounds\":{\"min\":[-0.5799999833106995,0,-0.41999998688697815],\"max\":[0.5799999833106995,1.4058139324188232,0.41999998688697815]},\"bytes\":35168,\"sha256\":\"2348a4ee9a11007dca5cced777c45a8c1565609e34082edbbbc0100e8cd08694\",\"authoredSpace\":\"instance-local\",\"boundsSpace\":\"scene\",\"assetFile\":\"sink.steel.q-s1-2348a4ee.glb\",\"thumbnailFile\":\"sink.steel.q-s1-2348a4ee.png\",\"thumbnailSha256\":\"THUMB_HASH\",\"noticeFile\":\"sink.steel.q-s1-2348a4ee.NOTICE.txt\",\"noticeSha256\":\"NOTICE_HASH\"}".replace('THUMB_HASH',receipt['sha256']).replace('NOTICE_HASH',sha(notice.read_bytes()))
assert old.count(entry)==1
data.write_text(old.replace(entry,new))
work=src/'wash-workspace.mjs'
old=read(work,'762edb338bf1669b57200cd4cba395bd2199fa87')
anchor=" '72ded944669c15f70a64624b0820805766f4a0e83f08fe03e9660d426478aae8':Object.freeze({assetFile:'sink.farm.q-a1-72ded944.glb',bytes:35132})"
assert old.count(anchor)==1
work.write_text(old.replace(anchor,anchor+",\n '2348a4ee9a11007dca5cced777c45a8c1565609e34082edbbbc0100e8cd08694':Object.freeze({assetFile:'sink.steel.q-s1-2348a4ee.glb',bytes:35168})"))
driver=ROOT/'tests/wash-retail-browser.py'
s=read(driver,'c42ad216997babc0fe0819a0fd6dccafcc117147')
import re
s,n=re.subn(r'(?<=[=!])250\b','310',s)
assert n==5
s=s.replace('sink.farm','sink.steel').replace('farm','steel').replace('FARM_RETAIL_LIFECYCLE_PASS','STEEL_RETAIL_LIFECYCLE_PASS').replace('OWNER_ART_ACCEPTED_IPHONE_NOT_RUN','OWNER_ART_PENDING_IPHONE_NOT_RUN')
driver.write_text(s)
# Preserve every negative/positive assertion, adapting only qualification status.
# Existing sink.steel negatives are now invalid after the deliberate admission.
native=ROOT/'tests/native-cooking-base.test.js'
t=read(native,'ce63ccc044afb8b487f97a5713bd954a24dab6ed')
old_negative="sku:'sink.steel'"
assert t.count(old_negative)==2
t=t.replace(old_negative,"sku:'sink.future'")
old_loop="for(const sku of ['sink.steel','sink.third'])"
assert t.count(old_loop)==1
t=t.replace(old_loop,"for(const sku of ['sink.future','sink.third'])")
old_positive="for(const who of ['alex','mira'])test(who+': admitted wash uses common stable base from first active frame, pause, reload and exit',()=>{\\n const state={kind:'wash',frame:{sku:'sink.farm',targetId:'wash-a',elapsed:0}};"
new_positive="for(const who of ['alex','mira'])for(const sku of ['sink.farm','sink.steel'])test(who+': admitted wash '+sku+' uses common stable base from first active frame, pause, reload and exit',()=>{\\n const state={kind:'wash',frame:{sku,targetId:'wash-a',elapsed:0}};"
# Explicit newline in the JS test source; no change to the test body or limits.
old_positive=old_positive.replace('\\n','\n')
new_positive=new_positive.replace('\\n','\n')
assert t.count(old_positive)==1
native.write_text(t.replace(old_positive,new_positive))
print('B25_NATIVE_TEST_FIXTURES_ADAPTED both admitted sinks, two unqualified controls',flush=True)
changes=subprocess.check_output(['git','diff','--name-only','HEAD','--','src'],cwd=ROOT,text=True).splitlines()
assert set(changes)=={'src/meshy-room-v3-data.js','src/wash-workspace.mjs'},changes
# Verify all pinned consumer bytes, not just filenames.
consumers={
 'a5-kitchen-motion.mjs':'b0b1489db50f8d27de538c6c1286d2f34d0d1f13','game.js':'1b6a28e6b81383180df9e376e5e3560c919e4361',
 'dirty-dishes-visual.js':'5c1f8eb52f7de539e6af59eb961f89875d559288','furniture-catalog.js':'09760e8f968168f14f69d506207bbefd4ac53ee0','furniture-layout.js':'ddf2500281cf17b4c52e03b7359ad0bcc4fffb37','furniture-shop.js':'71d2a67cacf06727b104bf795742fd38c5bb50c5','household.js':'5b19c8fb66e7454b7d655f61483e3889764cc172','kitchen.js':'4891f7758d727e9f73deddef0f94a92f2f4185fd','furniture-products.js':'1c078c85f172753912bc0c8250e2682321773747'}
for path,want in consumers.items():assert blob((src/path).read_bytes())==want,path
print('B25_DISPOSABLE_DATA_ONLY_PASS',receipt,flush=True)
