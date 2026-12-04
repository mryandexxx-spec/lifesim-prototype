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
 for(const sex of ['male','female'])for(const outfit of sex==='male'?['male_casualsuit02','male_worksuit01']:['female_casualsuit02','female_sportsuit01']){
  const {report,png}=await page.evaluate(async({sex,outfit})=>(await import('/probe.mjs')).run(sex,outfit),{sex,outfit});
  assert.deepEqual(report.candidates.map(c=>c.samples.length),[56,38,28]);
  assert.ok(report.candidates.every(c=>c.samples.every(s=>s.results.length===7)));
  await writeFile('artifacts/cas-studio-06/'+outfit+'-reduced.png',Buffer.from(png,'base64'));
  await writeFile('artifacts/cas-studio-06/'+outfit+'-reduced.json',JSON.stringify(report,null,2));
  const summary={sex,outfit,baselineExpr:report.baselineExpr,restored:report.restored,candidates:report.candidates.map(({samples,...c})=>c),visual:report.visual};
  summaries.push(summary);console.log('FACE_R3_RESULT',JSON.stringify(summary));cases+=report.candidates.reduce((n,c)=>n+c.samples.length*7,0);
 }
 assert.deepEqual(errors,[]);assert.equal(cases,3416);
 const selected=['four','three','two'].find(id=>summaries.every(r=>r.candidates.find(c=>c.id===id).qualified))??null;
 console.log('FACE_R3_COMPLETE',JSON.stringify({cases,outfits:4,selected,scope:'geometry screening only, no release admission'}));
}finally{await browser?.close();await new Promise(r=>server.close(r))}
