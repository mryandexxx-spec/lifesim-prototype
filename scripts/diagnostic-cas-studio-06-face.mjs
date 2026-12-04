/** Isolated browser probe. No production imports, save, donor integration or release. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {webkit} from 'playwright';
const root=resolve(process.argv[2]),script=join(dirname(fileURLToPath(import.meta.url)),'diagnostic-cas-studio-06-face-page.mjs');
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
 await mkdir('artifacts/cas-studio-06',{recursive:true});let cases=0;
 const summaries=[];
 for(const outfit of ['female_casualsuit02','female_sportsuit01']){
  const {report,png}=await page.evaluate(async({outfit})=>(await import('/probe.mjs')).run('female',outfit),{outfit});
  assert.equal(report.receipts.length,66);
  assert.ok(report.receipts.every(r=>Number.isFinite(r.current.ratio)&&Number.isFinite(r.current.normalCos)));
  assert.ok(report.restored.every(r=>r.differentPixelRatio===0));
  await writeFile('artifacts/cas-studio-06/'+outfit+'-contact.png',Buffer.from(png,'base64'));
  await writeFile('artifacts/cas-studio-06/'+outfit+'-contact.json',JSON.stringify(report,null,2));
  const failures=report.receipts.filter(r=>r.introduced.length);
  summaries.push({outfit,offset:report.offset,ids:report.ids,reference:report.reference,neighbors:report.neighbors,targetDeltas:report.targetDeltas,uv:report.uv,failures:failures.map(r=>({values:r.values,blink:r.blink,jawopen:r.jawopen,legacy:r.legacy,current:r.current,relativeToIdentity:r.relativeToIdentity,neighbors:r.neighbors,introduced:r.introduced}))});
  console.log('FACE_R4_RESULT',JSON.stringify(summaries.at(-1)));cases+=report.receipts.length;
 }
 assert.deepEqual(errors,[]);assert.equal(cases,132);
 console.log('FACE_R4_COMPLETE',JSON.stringify({cases,outfits:2,scope:'local geometry and matched blink renders only; no release admission'}));
}finally{await browser?.close();await new Promise(r=>server.close(r))}
