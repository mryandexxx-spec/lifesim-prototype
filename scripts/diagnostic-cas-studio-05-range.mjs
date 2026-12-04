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
 for(const sex of ['male','female']){
  const {report,sheets}=await page.evaluate(async sex=>(await import('/probe.mjs')).mixed(sex),sex);
  assert.equal(Object.keys(report.selectedTable).length,26);assert.equal(report.probes,49);
  assert.equal(report.qualifiedGeometryCases,98);assert.equal(report.attempts.at(-1).bad,0);assert.equal(report.heldValidation.cases,64);
  await writeFile('artifacts/cas-studio-05/'+sex+'-mixed.json',JSON.stringify(report,null,2));
  for(const s of sheets)await writeFile('artifacts/cas-studio-05/'+s.outfit+'-mixed.png',Buffer.from(s.png,'base64'));
  console.log('RANGE_R3_RESULT',JSON.stringify({sex,table:report.selectedTable,enhanced:report.enhanced,heldValidation:report.heldValidation,attempts:report.attempts,probes:report.probes,visual:report.visual}));
  cases+=report.qualifiedGeometryCases;
 }
 assert.deepEqual(errors,[]);assert.equal(cases,196);console.log('RANGE_R3_COMPLETE',{cases,outfits:4,blindCases:128,scope:'local repair and independent validation, no release admission'});
}finally{await browser?.close();await new Promise(r=>server.close(r))}
