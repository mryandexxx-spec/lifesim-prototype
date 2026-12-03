"""Isolated QA of exact B2 geometry, using unchanged native interaction assertions."""
import hashlib,sys,subprocess
from pathlib import Path
mode=sys.argv[1]
assert mode in ('cas','legacy')
game=Path('game') if mode=='cas' else Path('.')
site=game/'site' if mode=='cas' else game
asset=site/'assets/furniture/meshy-room-v3/chair.cross.b1-eaf8d0a9.glb'
assert hashlib.sha256(asset.read_bytes()).hexdigest()=='eaf8d0a9ea03719d71ff57a4cb5288ff2cc6bd859ea9591cd66c64b6f21647ac'
# Generate the already measured B2 candidate; overwrite only the ephemeral
# staged public asset on this isolated runner, not any Git or release file.
tmp=asset.with_suffix('.diagnostic.glb')
subprocess.run([sys.executable,str(game/'tests/diagnostic-chair-b2-candidate.py'),str(asset),str(tmp)],check=True)
assert len(tmp.read_bytes())==487444 and hashlib.sha256(tmp.read_bytes()).hexdigest()=='8abb666d0c17f9e9ffd70507b1d0dca52170706df13c33c84c2b81d01faae39b'
tmp.replace(asset)
print('B2_LIFECYCLE_EXACT_BYTES',hashlib.sha256(asset.read_bytes()).hexdigest(),flush=True)
def patch(path,changes):
 p=game/path;s=p.read_text()
 for old,new,count in changes:
  assert s.count(old)==count,(str(p),old,s.count(old),count)
  s=s.replace(old,new)
 p.write_text(s)
probe="""async id=>{const pc=await import('playcanvas'),app=pc.Application.getApplication(),n=app.root.findByName('F2 purchased / '+id)?.findByName('Meshy furniture chair.cross');if(!n?.enabled)return false;const ms=n.findComponents('render').filter(c=>c.enabled&&c.entity.enabled).flatMap(c=>c.meshInstances).filter(m=>m.visible!==false);if(ms.length!==1)return false;const p=[];if(ms[0].mesh.getPositions(p)!==908||p.length!==2724)return false;let z=Infinity;for(let i=2;i<p.length;i+=3)z=Math.min(z,p[i]);return Math.abs(z+.10594597458839417)<1e-5;}"""
if mode=='cas':
 anchor="     initial_visual=await page.evaluate("
 p=game/'tests/a5-seat-browser.py'
 s=p.read_text();assert s.count(anchor)==1
 # Keep all four native cases and both recovery cases; do not short-circuit.
 s=s.replace(anchor,"     assert await page.evaluate("+repr(probe)+",f.get('contactTarget',f['target'])),'B2 exact imported vertex geometry'\n"+anchor)
 p.write_text(s)
else:
 # Run only chair scenes in the existing fixture script (four normal,
 # or the already existing two recovery scenarios). Keep native assertions.
 changes=[
 ("  if(!recoveryOnly){","  if(false){",2),
 ("    if(recoveryOnly&&(actorId!=='alex'||sku!=='chair.cross'))continue;",
  "    if(sku!=='chair.cross'||(recoveryOnly&&actorId!=='alex'))continue;",1),
 ("const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});",
  "const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,recordVideo:{dir:'artifacts/ci-boot',size:{width:390,height:844}}});",1),
 ("  }finally{await ctx.close();}","  }finally{const video=page?.video();await ctx.close();if(video){await video.saveAs('artifacts/ci-boot/B2-'+(recoveryOnly?'recovery':'normal')+'-'+number+'.webm');await video.delete();}}",1),
 ("      await install();\n      await page.locator('#pause-btn').tap();",
  "      await page.waitForFunction("+probe+",id);\n      assert.ok(await page.evaluate(({id,yaw})=>__LifeSimFocusObjectQA(id,yaw),{id,yaw:205-root.world.furniture.instances.find(i=>i.instanceId===id).yaw}));\n      await install();\n      await page.locator('#pause-btn').tap();",1),
 ("      if(recoveryOnly){\n        await page.locator('#pause-btn').tap();",
  "      await page.screenshot({path:'artifacts/ci-boot/B2-seat-'+actorId+'.png'});\n      if(recoveryOnly){\n        await page.locator('#pause-btn').tap();",1),
 ("      await ready();\n      const install=", "      await ready();\n      await page.waitForFunction("+probe+",id);\n      const install=",1),
 ]
 patch('tests/fixture-motion-browser-smoke.mjs',changes)
print('B2_LIFECYCLE_READY',mode,flush=True)
