/** Isolated browser probe. No production imports, save, donor integration or release. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {webkit} from 'playwright';
const root=resolve(process.argv[2]),script=join(dirname(fileURLToPath(import.meta.url)),'diagnostic-cas-studio-04-morph-r2-page.mjs');
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path==='/'){res.setHeader('content-type','text/html');res.end('<canvas id="canvas" width="360" height="480" style="width:360px;height:480px"></canvas>');return}
  const p=path==='/probe.mjs'?script:resolve(root,'.'+path);
  if(p!==script&&!p.startsWith(root+'/'))throw Error('path');
  res.setHeader('content-type',path.endsWith('.mjs')?'text/javascript':path.endsWith('.json')?'application/json':'application/octet-stream');
  res.end(await readFile(p));
 }catch(e){res.statusCode=404;res.end(String(e))}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await webkit.launch();
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')console.log('BROWSER_CONSOLE',m.text())});
 await page.goto('http://127.0.0.1:'+server.address().port);
 for(const sex of ['male','female'])for(const outfit of sex==='male'?['male_casualsuit02','male_worksuit01']:['female_casualsuit02','female_sportsuit01']){
  const result=await page.evaluate(async({sex,outfit})=>(await import('/probe.mjs')).run(sex,outfit),{sex,outfit});
  console.log('MORPH_R2_RESULT',JSON.stringify(result));
  assert.equal(result.samples.length,4);assert.ok(result.samples.every(x=>x.sameRig&&x.sameMesh&&x.maxJointError<1e-6&&x.maxBindError<1e-6&&x.differentPixelRatio<.01&&x.meanChannelError<.5),'live/reference parity '+outfit);
  assert.ok(result.samples.some(x=>x.changedFromNeutral>.001),'visible deformation '+outfit);
 }
 assert.deepEqual(errors,[]);
 console.log('MORPH_R2_COMPLETE',{engine:'webkit',outfits:4,comparisons:16,scope:'body and outfit, sampled real idle pose, isolated scene'});
}finally{await browser?.close();await new Promise(r=>server.close(r))}
