import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {webkit} from 'playwright';
const stage=resolve(process.argv[2]),out=resolve(process.argv[3]),cases=JSON.parse(readFileSync(resolve(stage,'w06-cases.json')));
const browser=await webkit.launch({headless:true}),records=[];
try{
 const page=await browser.newPage({viewport:{width:640,height:720},deviceScaleFactor:1});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto('http://127.0.0.1:8765/a5-preview/w06.html');await page.waitForFunction(()=>!!window.w06,{},{timeout:60000});
 const clips=await page.evaluate(()=>window.w06.clips);
 const sample=(clip,fraction,angle)=>({clip,fraction,angle});
 const expected=['Toyxyz_Idle_relaxed','Toyxyz_Walk_forwards','Toyxyz_Action_sit_down','Toyxyz_Action_dance'];assert.deepEqual(clips,expected);
 for(const c of cases){
  mkdirSync(resolve(out,c.kind),{recursive:true});
  const baseline=new Map(),samples=[];
  for(const angle of [0,.78]){
   samples.push(sample(clips[0],.5,angle),sample(clips[2],.5,angle));
   if(c.mask==='masked'&&['222','offgrid'].includes(c.profile))samples.push(sample(clips[1],.25,angle),sample(clips[3],.25,angle));
  }
  if(c.mask==='masked'&&c.profile==='222')samples.push(sample(clips[2],.5,Math.PI),sample(clips[0],.5,Math.PI));
  for(const label of ['base','variant']){
   await page.evaluate(spec=>window.w06.load(spec),c.models[label]);
   for(const {clip,fraction,angle} of samples){
    const pose=await page.evaluate(([clip,angle,fraction])=>window.w06.sample(clip,angle,fraction),[clip,angle,fraction]),key=clip+'-'+angle+'-'+fraction;
    if(label==='base')baseline.set(key,pose);else{assert.deepEqual(pose.pose,baseline.get(key).pose,'same actual bones');assert.equal(pose.time,baseline.get(key).time);assert.deepEqual(pose.arms,baseline.get(key).arms)}
    const file=c.kind+'/'+c.profile+'-'+(c.bottom.includes('casual')?'jeans':'trousers')+'-'+c.mask+'-'+label+'-'+clip+'-'+angle+'-'+fraction+'.png';
    await page.screenshot({path:resolve(out,file)});
    records.push({kind:c.kind,profile:c.profile,bottom:c.bottom,mask:c.mask,label,file,clip,angle,fraction,time:pose.time,modelSHA256:pose.sha256});
   }
  }
  assert.notDeepEqual(baseline.get(clips[0]+'-0-0.5').pose,baseline.get(clips[2]+'-0-0.5').pose,'actual pose change');
 }
 assert.equal(records.length,224,'complete matched frame inventory');
 assert.deepEqual(errors,[]);assert.deepEqual(await page.evaluate(()=>window.w06.errors),[]);
 writeFileSync(resolve(out,'render.json'),JSON.stringify({engine:'WebKit software WebGL2',records,art:'REVIEW_REQUIRED',device:'NOT_TESTED'},null,2));
 console.log('W06_R3_RENDERED',records.length);
}finally{await browser.close()}
