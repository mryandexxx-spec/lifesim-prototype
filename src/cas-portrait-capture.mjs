/** One-shot portrait of an already-loaded CAS rig. No asset fetch, second
 * application, pose change or change to the user's camera. All GPU objects
 * are temporary and belong to this isolated render pass. */
import {graphicsLost,claimPortrait,readWebgpuPortrait} from './graphics-runtime.mjs';
const SIZE=128;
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
/** Resolve the real application's owner from the loaded actor's entities.
 * PlayCanvas 2.24.1 stores it on Entity._app (pinned engine source).
 * Do not use Application.getApplication() from an independently imported
 * engine module: the editor may have a separate module singleton. */
export function resolveEditorPortraitActor(actor,application=null){
 if(!actor)return null;
 const candidates=[actor.wrapper,actor.model,...(Array.isArray(actor.bones)?actor.bones:[])];
 let app=null;
 for(let node of candidates){while(node){if(node._app?.root&&node._app?.graphicsDevice){app=node._app;break;}node=node.parent;}if(app)break;}
 app??=application?.root&&application?.graphicsDevice?application:null;
 if(!app)return null;
 const head=actor.bones?.find?.(b=>b.name==='head')??actor.model?.findByName?.('head')??app.root.findByName('head');
 if(!head)return null;
 let subject=actor.wrapper??actor.model;
 if(!subject?.getRotation){subject=head;while(subject?.parent&&subject.parent!==app.root)subject=subject.parent;}
 const belongs=node=>{while(node){if(node===app.root)return true;node=node.parent;}return false;};
 if(!subject?.getRotation||subject===app.root||!belongs(subject)||!belongs(head))return null;
 const position=head.getPosition(),front=subject.getRotation().transformVector(position.clone().set(0,0,1));
 return {app,head:position,yaw:Math.atan2(front.x,front.z)*180/Math.PI};
}
/** WebGL keeps its synchronous small read. WebGPU waits for the real texture
 * map while holding normal frame submission and every temporary GPU object.
 * The previous target is unbound before yielding or destroying resources.
 * This is intentionally not called per frame. */
export async function captureCasPortraitCanvas({pc,app,subject,head,yaw,document:doc,onDiagnostic=()=>{}}){
 const report=(stage,error)=>{try{onDiagnostic(stage,error?String(error):null)}catch{}};
 if(!app?.graphicsDevice||!subject||!head||![head.x,head.y,head.z,yaw].every(Number.isFinite)){report('invalid-subject');return null;}
 const meshes=portraitMeshes(subject);if(!meshes.length){report('no-meshes');return null;}
 const device=app.graphicsDevice,composition=app.scene.layers;
 if(graphicsLost(device)){report('device-lost');return null;}
 const releasePortrait=claimPortrait(app);
 if(!releasePortrait){report('portrait-busy');return null;}
 let color,target,layer,camera,key,fill,added=false,stage='setup',previous=null,reading=false;
 try{
  color=new pc.Texture(device,{name:'CAS portrait color',width:SIZE,height:SIZE,format:pc.PIXELFORMAT_RGBA8,mipmaps:false});
  target=new pc.RenderTarget({name:'CAS portrait',colorBuffer:color,depth:true,samples:1,...(pc.RENDERTARGET_ORIGIN_TOP!==undefined?{origin:pc.RENDERTARGET_ORIGIN_TOP}:{flipY:true})});
  layer=new pc.Layer({name:'CAS portrait only'});composition.push(layer);added=true;layer.addMeshInstances(meshes,true);
  camera=new pc.Entity('Temporary CAS portrait camera',app);
  camera.addComponent('camera',{layers:[layer.id],renderTarget:target,priority:100,clearColor:new pc.Color(.88,.92,.86,1),clearColorBuffer:true,clearDepthBuffer:true,projection:pc.PROJECTION_ORTHOGRAPHIC,orthoHeight:.30,nearClip:.1,farClip:5});
  const centre=new pc.Vec3(head.x,head.y+.055,head.z),a=yaw*Math.PI/180;
  camera.setPosition(centre.x+Math.sin(a)*1.5,centre.y+.04,centre.z+Math.cos(a)*1.5);camera.lookAt(centre);app.root.addChild(camera);
  const light=(name,intensity,pitch,azimuth)=>{const e=new pc.Entity(name,app);e.addComponent('light',{type:'directional',color:new pc.Color(1,1,1),intensity,castShadows:false,layers:[layer.id]});e.setEulerAngles(pitch,azimuth,0);app.root.addChild(e);return e;};
  key=light('Temporary CAS portrait key',1.25,45,yaw+35);fill=light('Temporary CAS portrait fill',.65,25,yaw-45);
  stage='render';app.render();
  stage='readback';const rgba=new Uint8Array(SIZE*SIZE*4);
  if(device.isWebGPU){
   // Disable the temporary camera and unbind its target before yielding.
   // Keep all owned objects alive until the genuine map has settled.
   await readWebgpuPortrait({device,color,target,camera,data:rgba,size:SIZE});
  }else{
   previous=device.getRenderTarget();device.setRenderTarget(target);reading=true;
   device.updateBegin();device.readPixels(0,0,SIZE,SIZE,rgba);
   device.updateEnd();reading=false;
   device.setRenderTarget(previous===target?null:previous);device.updateBegin();device.updateEnd();
  }
  // Reject an empty buffer before returning; contrast/format validation
  // remains in the shared JPEG encoder.
  if(!rgba.some((v,i)=>i%4!==3&&v!==0)){report('empty-readback');return null;}
  stage='canvas';const canvas=doc.createElement('canvas');canvas.width=SIZE;canvas.height=SIZE;
  const ctx=canvas.getContext('2d',{alpha:false}),image=ctx.createImageData(SIZE,SIZE);image.data.set(rgba);ctx.putImageData(image,0,0);return canvas;
 }catch(e){report(stage,e);if(device.isWebGPU)throw e;return null;}
 finally{
  if(reading){try{device.updateEnd();}catch{}}
  // app.render() can leave the portrait framebuffer current even on a
  // failed render. Never destroy the currently bound target.
  try{if(target&&device.getRenderTarget()===target){device.setRenderTarget(previous===target?null:previous);if(!device.isWebGPU){device.updateBegin();device.updateEnd();}}}catch{}
  for(const entity of [camera,key,fill])try{entity?.destroy();}catch{}
  if(added){try{layer.clearMeshInstances(true);}catch{}try{composition.remove(layer);}catch{}}
  try{target?.destroy();}catch{}try{color?.destroy();}catch{}
  releasePortrait();
 }
}
/** Editor-only native camera capture. The editor owns exactly one verified
 * model and one screen camera. Copy the real rendered pixels synchronously
 * before WebGL can discard them, and always restore the editor camera.
 * Never use this path on the live game camera. */
export function captureEditorPortraitCanvas({pc,app,head,yaw,document:doc}){
 const source=app?.graphicsDevice?.canvas;
 if(!source?.width||!source?.height||!head||![head.x,head.y,head.z,yaw].every(Number.isFinite))return null;
 const cameras=(app.root.findComponents('camera')||[]).filter(c=>c.enabled!==false&&c.entity?.enabled!==false&&!c.renderTarget);
 if(cameras.length!==1)return null;
 const camera=cameras[0],entity=camera.entity;
 const position=entity.getPosition().clone(),rotation=entity.getRotation().clone(),projection=camera.projection,orthoHeight=camera.orthoHeight;
 try{
  const centre={x:head.x,y:head.y+.055,z:head.z},a=yaw*Math.PI/180;
  camera.projection=pc.PROJECTION_ORTHOGRAPHIC;
  camera.orthoHeight=.30*Math.max(1,source.height/source.width);
  entity.setPosition(centre.x+Math.sin(a)*1.5,centre.y+.04,centre.z+Math.cos(a)*1.5);entity.lookAt(centre.x,centre.y,centre.z);
  app.render();
  const result=doc.createElement('canvas');result.width=SIZE;result.height=SIZE;
  const size=Math.min(source.width,source.height),ctx=result.getContext('2d',{alpha:false});
  ctx.drawImage(source,(source.width-size)/2,(source.height-size)/2,size,size,0,0,SIZE,SIZE);
  return result;
 }catch{return null;}
 finally{
  camera.projection=projection;camera.orthoHeight=orthoHeight;
  entity.setPosition(position);entity.setRotation(rotation);
  try{app.render()}catch{}
 }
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
