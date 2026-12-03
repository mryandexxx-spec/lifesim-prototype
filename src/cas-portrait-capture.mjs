/** One-shot portrait of an already-loaded CAS rig. No asset fetch, second
 * application, pose change or change to the user's camera. All GPU objects
 * are temporary and belong to this isolated render pass. */
const SIZE=128;
function bounded(promise,ms){
 return new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('portrait timeout')),ms);
  Promise.resolve(promise).then(v=>{clearTimeout(timer);resolve(v)},e=>{clearTimeout(timer);reject(e)});
 });
}
export function portraitMeshes(subject){
 if(!subject?.findComponents)return [];
 const enabled=entity=>{for(let node=entity;node;node=node.parent){if(node.enabled===false)return false;if(node===subject)return true;}return false;};
 const out=new Set();
 for(const kind of ['render','model'])for(const component of subject.findComponents(kind)||[]){
  if(component.enabled===false||!enabled(component.entity))continue;
  for(const instance of component.meshInstances||[])if(instance.visible!==false)out.add(instance);
 }
 return [...out];
}
export async function captureCasPortraitCanvas({pc,app,subject,head,yaw,document:doc}){
 if(!app?.graphicsDevice||!subject||!head||![head.x,head.y,head.z,yaw].every(Number.isFinite))return null;
 const meshes=portraitMeshes(subject);if(!meshes.length)return null;
 const device=app.graphicsDevice,composition=app.scene.layers;
 let color,target,layer,camera,key,fill,added=false,pixels;
 try{
  color=new pc.Texture(device,{name:'CAS portrait color',width:SIZE,height:SIZE,format:pc.PIXELFORMAT_RGBA8,mipmaps:false});
  // Native WebGL is bottom-up; request a top-down render target so the
  // returned RGBA rows can be copied into an ordinary 2D canvas directly.
  target=new pc.RenderTarget({name:'CAS portrait',colorBuffer:color,depth:true,samples:1,...(pc.RENDERTARGET_ORIGIN_TOP!==undefined?{origin:pc.RENDERTARGET_ORIGIN_TOP}:{flipY:true})});
  layer=new pc.Layer({name:'CAS portrait only'});composition.push(layer);added=true;layer.addMeshInstances(meshes,true);
  camera=new pc.Entity('Temporary CAS portrait camera');
  camera.addComponent('camera',{layers:[layer.id],renderTarget:target,priority:100,clearColor:new pc.Color(.88,.92,.86,1),clearColorBuffer:true,clearDepthBuffer:true,projection:pc.PROJECTION_ORTHOGRAPHIC,orthoHeight:.30,nearClip:.1,farClip:5});
  const centre=new pc.Vec3(head.x,head.y+.055,head.z),a=yaw*Math.PI/180;
  camera.setPosition(centre.x+Math.sin(a)*1.5,centre.y+.04,centre.z+Math.cos(a)*1.5);camera.lookAt(centre);app.root.addChild(camera);
  const light=(name,intensity,pitch,azimuth)=>{const e=new pc.Entity(name);e.addComponent('light',{type:'directional',color:new pc.Color(1,1,1),intensity,castShadows:false,layers:[layer.id]});e.setEulerAngles(pitch,azimuth,0);app.root.addChild(e);return e;};
  key=light('Temporary CAS portrait key',1.25,45,yaw+35);fill=light('Temporary CAS portrait fill',.65,25,yaw-45);
  // One render; the game camera still renders its usual layers and target.
  app.render();
  pixels=color.read(0,0,SIZE,SIZE,{renderTarget:target,immediate:true});
 }catch{return null;}
 finally{
  // Detach BEFORE awaiting readback, so no temporary camera/layer can be
  // rendered by the following normal frame. Only the tiny target survives.
  for(const entity of [camera,key,fill])try{entity?.destroy();}catch{}
  if(added){try{layer.clearMeshInstances(true);}catch{}try{composition.remove(layer);}catch{}}
  if(!pixels){try{target?.destroy();}catch{}try{color?.destroy();}catch{}}
 }
 try{
  const rgba=await bounded(pixels,2500);if(!rgba||rgba.length!==SIZE*SIZE*4)return null;
  const canvas=doc.createElement('canvas');canvas.width=SIZE;canvas.height=SIZE;
  const ctx=canvas.getContext('2d',{alpha:false}),image=ctx.createImageData(SIZE,SIZE);image.data.set(rgba);ctx.putImageData(image,0,0);return canvas;
 }catch{return null;}
 finally{try{target?.destroy();}catch{}try{color?.destroy();}catch{}}
}
/** Exact owner/appearance cache hydration: one flight, at most three failed
 * actual captures per key, no capture while the actor is unsafe/unavailable. */
export function createActivePortraitHydrator({cache,keyFor,eligible,capture,onReady=()=>{},now=Date.now,retryMs=10000,maxAttempts=3}){
 const entries=new Map();let flight=null;
 const current=(id,row)=>entries.get(id)===row&&keyFor(id)===row.key;
 const notify=id=>{try{onReady(id)}catch{}};
 async function run(ids){
  const active=new Set(ids);for(const id of entries.keys())if(!active.has(id))entries.delete(id);
  for(const id of active){
   const key=keyFor(id);if(!key){entries.delete(id);continue;}
   let row=entries.get(id);if(row?.key!==key){row={key,checked:false,source:null,attempts:0,retryAt:0};entries.set(id,row);}
   if(row.source)continue;
   let url=cache.peek?.(key)||null;
   if(!row.checked&&!url){row.checked=true;try{url=await cache.read(key)}catch{}}
   if(!current(id,row))continue;
   if(url){row.source='cache';notify(id);continue;}
   if(row.attempts>=maxAttempts||now()<row.retryAt||!eligible(id))continue;
   row.attempts++;let photo=null;try{photo=await capture(id)}catch{}
   if(!current(id,row))continue;
   if(!photo){row.retryAt=now()+retryMs;continue;}
   try{row.persisted=await cache.write(key,photo)===true}catch{row.persisted=false;}
   if(!current(id,row))continue;
   // Optional persistent storage never blocks or replaces a game save.
   row.source='captured';notify(id);
  }
 }
 return Object.freeze({pump(ids){if(flight)return flight;flight=run([...ids]).finally(()=>{flight=null});return flight;},
  status:()=>[...entries].map(([id,row])=>({id,source:row.source,attempts:row.attempts,persisted:row.persisted??null}))});
}
