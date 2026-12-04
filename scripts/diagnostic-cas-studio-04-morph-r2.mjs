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
  if(path==='/'){res.setHeader('content-type','text/html');res.end('<script type="importmap">{"imports":{"playcanvas":"/build/playcanvas.mjs"}}</script><canvas id="canvas" width="360" height="480" style="width:360px;height:480px"></canvas>');return}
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
 for(const [sex,outfit] of [['male','male_casualsuit02'],['female','female_sportsuit01']]){
  const result=await page.evaluate(async({sex,outfit})=>(await import('/probe.mjs')).continuous(sex,outfit),{sex,outfit});
  console.log('MORPH_R3_RESULT',JSON.stringify(result));
  assert.equal(result.frames,90);assert.equal(result.samples.length,3);
  assert.ok(result.samples.every(x=>Math.abs(x.time-x.referenceTime)<1e-5&&x.maxJointError<1e-6&&x.maxRotationError<1e-6&&x.maxBindError<1e-6&&x.differentPixelRatio<.01&&x.meanChannelError<.5),'animated live/reference parity '+outfit);
 }
 assert.deepEqual(errors,[]);
 console.log('MORPH_R3_COMPLETE',{engine:'webkit',frames:180,comparisons:6,scope:'real native idle track, isolated body and outfit'});
}finally{await browser?.close();await new Promise(r=>server.close(r))}
