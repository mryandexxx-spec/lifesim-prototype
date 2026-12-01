import {webkit} from 'playwright';
import {writeFileSync} from 'node:fs';
const browser=await webkit.launch();
const reports=[];
try{
 for(const width of [320,390]){
  const page=await browser.newPage({viewport:{width,height:width===320?568:844},hasTouch:true,isMobile:true});
  await page.goto('http://127.0.0.1:8765/artifacts/mob-03r1/ui.html');await page.waitForFunction(()=>typeof window.mobUi==='function');
  for(const n of [100,1000])for(const mode of ['full','paged','virtual']){
   const r=await page.evaluate(([mode,n])=>window.mobUi(mode,n),[mode,n]);
   if(mode==='paged'){
    await page.locator('#next').tap();const target=page.locator('[data-index="20"]');await target.tap();
    if(await page.evaluate(()=>window.mobSelected())!=='resident_23')throw Error('wrong paged selection');
   }else {
    const target=page.locator('[data-index="'+(n-1)+'"]');await target.tap();
    if(await page.evaluate(()=>window.mobSelected())!==await page.evaluate(n=>window.mobExpected(n),n))throw Error('wrong end selection');
   }
   reports.push({width,...r,actualTouchSelection:true});
  }
  if(width===320){const storage=await page.evaluate(()=>window.mobStorage());console.log('migration',JSON.stringify(storage));writeFileSync('artifacts/mob-03r1/migration.json',JSON.stringify(storage,null,2));}
  await page.close();
 }
}finally{await browser.close();}
console.log('ui',JSON.stringify(reports));writeFileSync('artifacts/mob-03r1/ui.json',JSON.stringify(reports,null,2));
