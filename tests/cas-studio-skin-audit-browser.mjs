/** Isolated diagnostic only. Observe pinned engine, never patch ownership. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {webkit} from 'playwright';
const seed=JSON.parse(readFileSync('seed.json','utf8')),browser=await webkit.launch();
const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1,serviceWorkers:'block'}),page=await ctx.newPage(),errors=[];
page.on('pageerror',e=>errors.push(String(e)));page.on('dialog',d=>void d.accept());
await ctx.addInitScript(s=>{if(!localStorage.getItem(s.key))localStorage.setItem(s.key,s.raw);localStorage.setItem(s.tour,'done')},seed);
const tap=id=>page.locator('#'+id).tap(),state=()=>page.evaluate(()=>__CASStudioQA.state());
const ready=()=>page.waitForFunction(()=>{const s=__CASStudioQA.state(),p=s.preview;return s.lease?.phase==='ready'&&p?.ready&&!p.error&&p.lastRender?.recipeKey&&p.rows.length===1},{},{timeout:120000});
try{
 await page.goto('http://127.0.0.1:8765/?mob=qa&furniture=qa&cas-studio=qa',{waitUntil:'domcontentloaded'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:120000});
 await page.waitForFunction(()=>__LifeSimMOBR4QA.status().ready&&__CASStudioQA.state().live.rigs.length===2&&__CASStudioQA.state().live.rigs.every(r=>r.bones===104),{},{timeout:60000});
 if(!(await state()).world.paused)await tap('pause-btn');
 await tap('view-toggle');await tap('menu-cas-create-btn');await page.locator('#cas-create-dialog[open]').waitFor();
 await page.evaluate(async()=>{
  const pc=await import('playcanvas'),app=pc.Application.getApplication('game-canvas'),device=app.graphicsDevice;
  if(!(device.textures instanceof Set))throw Error('expected actual device texture Set');
  const records=new Map(),events=[],proto=pc.SkinInstance.prototype,init=proto.init,resolve=proto.resolve,destroy=proto.destroy,td=pc.Texture.prototype.destroy;
  // Store primitives only; never retain engine resources or alter return values.
  const owner=e=>({name:e?.name??null,guid:e?.getGuid?.()??null});
  proto.init=function(...args){const result=init.apply(this,args),t=this.boneTexture;if(t){records.set(t.id,{id:t.id,bones:args[1],width:t.width,height:t.height,size:t.gpuSize,stack:String(new Error().stack).split('\n').slice(1,9)});events.push({type:'init',id:t.id})}return result};
  proto.resolve=function(root,entity){const result=resolve.call(this,root,entity),r=records.get(this.boneTexture?.id);if(r){r.root=owner(root);r.entity=owner(entity)}return result};
  proto.destroy=function(...args){if(this.boneTexture)events.push({type:'skinDestroy',id:this.boneTexture.id});return destroy.apply(this,args)};
  pc.Texture.prototype.destroy=function(...args){if(this.name==='skin')events.push({type:'textureDestroy',id:this.id});return td.apply(this,args)};
  const desc=Object.getOwnPropertyDescriptor(pc.RenderComponent.prototype,'rootBone'),set=desc?.set;
  if(!set)throw Error('render.rootBone setter unavailable');
  const ids=c=>(c.meshInstances??[]).map(m=>m.skinInstance?.boneTexture?.id??null);
  Object.defineProperty(pc.RenderComponent.prototype,'rootBone',{...desc,set:function(value){const before=ids(this),result=set.call(this,value),after=ids(this);if(before.length>1&&(before.some(x=>x!==null)||after.some(x=>x!==null)))events.push({type:'multiRoot',entity:owner(this.entity),root:owner(value),before,after});return result}});
  function snapshot(label){
   const refs=new Map();
   for(const kind of ['render','model'])for(const c of app.root.findComponents(kind))for(const m of c.meshInstances??[]){
    const t=m.skinInstance?.boneTexture;if(!t)continue;
    if(!refs.has(t.id))refs.set(t.id,[]);refs.get(t.id).push({entity:c.entity?.name,root:m.skinInstance.rootBone?.name});
   }
   const all=[...device.textures],skins=all.filter(t=>t.name==='skin').map(t=>({id:t.id,w:t.width,h:t.height,size:t.gpuSize,accounted:t._gpuSize,refs:refs.get(t.id)??[]}));
   return {label,vram:app.stats.vramTotalBytes,deviceVram:{...device._vram},textureCount:all.length,skinCount:skins.length,skins,records:[...records.values()],events:events.slice()};
  }
  window.__skinAudit={snapshot};
 });
 const audit=label=>page.evaluate(label=>__skinAudit.snapshot(label),label);
 const baseline=await audit('baseline'),baseIds=new Set(baseline.skins.map(t=>t.id)),rootBefore=(await state()).world.root;
 console.log('SKIN_AUDIT_BASELINE',JSON.stringify({vram:baseline.vram,deviceVram:baseline.deviceVram,textureCount:baseline.textureCount,skinCount:baseline.skinCount,skins:baseline.skins}));
 const exits=[];
 for(let cycle=0;cycle<3;cycle++){
  await tap('cas-studio-qa-open');await ready();
  const first=await state(),open=await audit('open-'+cycle);
  assert.ok(first.preview.rows[0].visible&&first.preview.rows[0].bones===104&&!first.preview.rows[0].fallback);
  await tap('studio-native-outfit');
  await page.waitForFunction(old=>{const p=__CASStudioQA.state().preview;return p.ready&&!p.error&&p.owned.owned===1&&p.appearance.base.outfitId!==old&&p.lastRender?.recipeKey===JSON.stringify({...p.appearance,slots:Object.fromEntries(Object.entries(p.appearance.slots).sort(([a],[b])=>a<b?-1:a>b?1:0))})},first.preview.appearance.base.outfitId,{timeout:120000});
  const edited=await audit('edit-'+cycle);
  await tap('studio-native-close');await page.locator('#cas-studio-native').waitFor({state:'detached',timeout:120000});
  const s=await state(),exit=await audit('exit-'+cycle);
  assert.ok(s.last.exactRoots&&s.last.exactLayers&&s.last.sameCanvas&&s.last.previewRows===0);
  assert.equal(s.world.root,rootBefore);
  const added=exit.skins.filter(t=>!baseIds.has(t.id));
  const report={cycle,open:{skin:open.skinCount,textures:open.textureCount,vram:open.vram},edit:{skin:edited.skinCount,textures:edited.textureCount,vram:edited.vram},exit:{skin:exit.skinCount,textures:exit.textureCount,vram:exit.vram,deviceVram:exit.deviceVram},added,records:exit.records.filter(r=>added.some(t=>t.id===r.id)),events:exit.events.filter(e=>added.some(t=>t.id===e.id||e.before?.includes(t.id)||e.after?.includes(t.id)))};
  exits.push(report);console.log('SKIN_AUDIT_CYCLE',JSON.stringify(report));
  assert.deepEqual(added,[],'retired GLB skin must not remain in device registry');
  assert.deepEqual(exit.skins.map(t=>t.id).sort((a,b)=>a-b),baseline.skins.map(t=>t.id).sort((a,b)=>a-b),'all original world skin IDs remain; no new skin survives');
  assert.equal(exit.textureCount,baseline.textureCount,'actual texture Set returns to baseline');
  assert.equal(exit.deviceVram.tex,baseline.deviceVram.tex,'texture VRAM returns exactly to baseline');
  assert.equal(exit.deviceVram.vb,baseline.deviceVram.vb);
  assert.equal(exit.deviceVram.ib,baseline.deviceVram.ib);
  assert.ok(exit.skins.every(t=>t.refs.length>0),'all remaining skins have real scene owners');
  if(cycle>0)assert.equal(exit.vram,exits[0].exit.vram,'total VRAM stable after first warm cycle');
 }
 assert.deepEqual(errors,[]);
 console.log('SKIN_AUDIT_PASS',JSON.stringify({cycles:exits.length,added:exits.at(-1).added.length,bytes:exits.at(-1).added.reduce((n,t)=>n+(t.accounted??0),0),vramDelta:exits.at(-1).exit.vram-baseline.vram}));
}finally{await ctx.close();await browser.close()}
