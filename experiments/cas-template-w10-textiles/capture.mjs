import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {webkit} from 'playwright';
const stage=resolve(process.argv[2]),out=resolve(process.argv[3]),cases=JSON.parse(readFileSync(resolve(stage,'w10-cases.json')));
const browser=await webkit.launch({headless:true}),records=[];
try{
 const page=await browser.newPage({viewport:{width:640,height:720},deviceScaleFactor:1});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto('http://127.0.0.1:8765/a5-preview/w10.html');await page.waitForFunction(()=>!!window.w10,{},{timeout:60000});
 const clips=await page.evaluate(()=>window.w10.clips);
 assert.deepEqual(clips,['Toyxyz_Idle_relaxed','Toyxyz_Walk_forwards','Toyxyz_Action_sit_down','Toyxyz_Action_dance']);
 for(const c of cases){
  const dir=c.bottom.includes('indigo')||c.bottom.includes('sand')?'derived':'legacy';
  mkdirSync(resolve(out,dir),{recursive:true});
  const baseline=new Map(),samples=[[clips[0],.5,0],[clips[1],.25,.78],[clips[2],.5,0],[clips[3],.25,.78],[clips[3],.65,-.78]];
  for(const label of ['base','navy','cream','burgundy']){
   await page.evaluate(spec=>window.w10.load(spec),c.models[label]);
   for(const [clip,fraction,angle] of samples){
    const pose=await page.evaluate(([clip,angle,fraction])=>window.w10.sample(clip,angle,fraction),[clip,angle,fraction]),key=clip+'-'+angle+'-'+fraction;
    if(label==='base')baseline.set(key,pose);else{assert.deepEqual(pose.pose,baseline.get(key).pose,'same actual bones');assert.equal(pose.time,baseline.get(key).time);assert.deepEqual(pose.arms,baseline.get(key).arms)}
    assert.equal(pose.sha256,c.models[label].sha256);
    const file=dir+'/'+c.profile+'-'+c.bottom+'-'+label+'-'+clip+'-'+angle+'-'+fraction+'.png';
    await page.screenshot({path:resolve(out,file)});
    records.push({profile:c.profile,bottom:c.bottom,label,file,clip,angle,fraction,time:pose.time,modelSHA256:pose.sha256});
   }
  }
  assert.notDeepEqual(baseline.get(clips[0]+'-0-0.5').pose,baseline.get(clips[2]+'-0-0.5').pose,'actual pose change');
 }
 assert.equal(records.length,80,'complete matched frame inventory');
 assert.deepEqual(errors,[]);assert.deepEqual(await page.evaluate(()=>window.w10.errors),[]);
 writeFileSync(resolve(out,'render.json'),JSON.stringify({engine:'WebKit software WebGL',records,art:'REVIEW_REQUIRED',device:'NOT_TESTED'},null,2));
 console.log('W10_TEXTILES_RENDER_PASS',records.length);
}finally{await browser.close()}
