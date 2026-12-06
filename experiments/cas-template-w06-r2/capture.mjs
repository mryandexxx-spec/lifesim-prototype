import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {webkit} from 'playwright';
const stage=resolve(process.argv[2]),out=resolve(process.argv[3]),cases=JSON.parse(readFileSync(resolve(stage,'w06-cases.json')));
const browser=await webkit.launch({headless:true});
const records=[];
try{
 const page=await browser.newPage({viewport:{width:640,height:720},deviceScaleFactor:1});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto('http://127.0.0.1:8765/a5-preview/w06.html');await page.waitForFunction(()=>!!window.w06,{},{timeout:60000});
 const clips=await page.evaluate(()=>window.w06.clips);
 for(const c of cases){
  const baseline=new Map();
  for(const label of ['base','variant']){
   await page.evaluate(spec=>window.w06.load(spec),c.models[label]);
   const samples=clips.map(clip=>({clip,fraction:clip.includes('Walk')?.25:clip.includes('dance')?.25:.5}));
   if(c.profile==='222'&&c.bottom.includes('casual')&&c.mask==='masked')samples.push({clip:'Toyxyz_Action_dance',fraction:.75});
   for(const {clip,fraction} of samples)for(const angle of [0,.78]){
    const pose=await page.evaluate(([clip,angle,fraction])=>window.w06.sample(clip,angle,fraction),[clip,angle,fraction]);
    const key=clip+'-'+angle+'-'+fraction;
    if(label==='base')baseline.set(key,pose);else{assert.deepEqual(pose.pose,baseline.get(key).pose,'same actual bones at matched sample');assert.equal(pose.time,baseline.get(key).time);assert.deepEqual(pose.arms,baseline.get(key).arms,'same actual arm joints')}
    const file=c.profile+'-'+(c.bottom.includes('casual')?'jeans':'trousers')+'-'+c.mask+'-'+label+'-'+clip+'-'+angle+'-'+fraction+'.png';
    await page.screenshot({path:resolve(out,file)});
    records.push({profile:c.profile,bottom:c.bottom,mask:c.mask,label,file,clip,angle,fraction,arms:pose.arms,time:pose.time,modelSHA256:pose.sha256});
   }
  }
  assert.notDeepEqual(baseline.get(clips[0]+'-0-0.5').pose,baseline.get(clips[1]+'-0-0.25').pose,'actual animated pose must change');
 }
 assert.equal(records.length,148,'complete matched frame inventory');
 assert.deepEqual(errors,[]);assert.deepEqual(await page.evaluate(()=>window.w06.errors),[]);
 writeFileSync(resolve(out,'render.json'),JSON.stringify({engine:'WebKit software WebGL2',records,art:'REVIEW_REQUIRED',device:'NOT_TESTED'},null,2));
 console.log('W06_RENDERED',records.length);
}finally{await browser.close()}
