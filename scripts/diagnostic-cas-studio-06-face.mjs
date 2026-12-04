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
 for(const [sex,outfit] of [['male','male_casualsuit02'],['female','female_casualsuit02']]){
  const {report,png}=await page.evaluate(async({sex,outfit})=>(await import('/probe.mjs')).run(sex,outfit),{sex,outfit});
  assert.ok(report.profiles.length>0);
  assert.equal(report.visual.length,report.profiles.length*25);
  assert.ok(report.restored.every(r=>r.differentPixelRatio===0));
  await writeFile('artifacts/cas-studio-06/'+sex+'-donors.png',Buffer.from(png,'base64'));
  await writeFile('artifacts/cas-studio-06/'+sex+'-donors.json',JSON.stringify(report,null,2));
  summaries.push({sex,profiles:report.profiles,restored:report.restored,visualCases:report.visual.length});
  console.log('FACE_R5_RESULT',JSON.stringify(summaries.at(-1)));cases+=report.visual.length;
 }
 assert.deepEqual(errors,[]);
 console.log('FACE_R5_COMPLETE',JSON.stringify({cases,profiles:summaries.reduce((n,r)=>n+r.profiles.length,0),scope:'rendered donor samples, not contact or production admission'}));
}finally{await browser?.close();await new Promise(r=>server.close(r))}
