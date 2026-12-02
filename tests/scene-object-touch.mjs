export async function sceneObjectPoint(page,id,{allowFocus=true}={}){
 const point=()=>page.evaluate(id=>window.__LifeSimObjectTapQA(id),id);
 const frame=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 await frame();let p=await point();if(p||!allowFocus)return p;
 for(const yaw of [45,-45,135,-135,0,90]){
  if(!await page.evaluate(({id,yaw})=>window.__LifeSimFocusObjectQA(id,yaw),{id,yaw}))break;
  await frame();p=await point();if(p)return p;
 }
 return null;
}
export async function openSceneObject(page,id){
 const p=await sceneObjectPoint(page,id);
 if(!p)throw Error('No ray-verified visible scene point for '+id);
 await page.touchscreen.tap(p.x,p.y);
 await page.locator('#action-sheet').waitFor({state:'visible',timeout:10000});
 return p;
}
