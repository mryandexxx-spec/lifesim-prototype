/** Isolated browser probe. No production imports, save, donor integration or release. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {webkit} from 'playwright';
const root=resolve(process.argv[2]),script=join(dirname(fileURLToPath(import.meta.url)),'diagnostic-cas-studio-05-range-page.mjs');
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
 await mkdir('artifacts/cas-studio-05',{recursive:true});let cases=0;
 for(const sex of ['male','female'])for(const outfit of sex==='male'?['male_casualsuit02','male_worksuit01']:['female_casualsuit02','female_sportsuit01']){
  const {report,png}=await page.evaluate(async({sex,outfit})=>(await import('/probe.mjs')).run(sex,outfit),{sex,outfit});
  assert.equal(report.samples.length,18);
  assert.ok(report.samples.every(x=>x.gain===1||x.geometryVsOriginal.some(m=>m.maxDelta>1e-6)),'source amplification observed');
  await writeFile('artifacts/cas-studio-05/'+outfit+'.png',Buffer.from(png,'base64'));
  await writeFile('artifacts/cas-studio-05/'+outfit+'.json',JSON.stringify(report,null,2));
  console.log('RANGE_R1_RESULT',JSON.stringify({sex,outfit,neutralBounds:report.neutralBounds,samples:report.samples.map(x=>({axis:x.axis,sign:x.sign,gain:x.gain,size:x.bounds.size,maxJointDelta:x.maxJointDelta,neutralPixels:x.neutralDifference.map(z=>z.differentPixelRatio),endpointPixels:x.endpointDifference.map(z=>z.differentPixelRatio),stress:x.geometryVsOriginal.map(({mesh,primitive,maxDelta,smallArea,largeArea,opposed,triangles})=>({mesh,primitive,maxDelta,smallArea,largeArea,opposed,triangles}))}))}));
  cases+=report.samples.length;
 }
 assert.deepEqual(errors,[]);
 assert.equal(cases,72);console.log('RANGE_R1_COMPLETE',{engine:'webkit',outfits:4,cases,views:2,scope:'diagnostic only; no range admission'});
}finally{await browser?.close();await new Promise(r=>server.close(r))}
