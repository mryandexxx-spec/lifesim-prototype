/** GFX-09 staged-only renderer compatibility. No simulation or storage owner. */
const portraitFlights=new WeakSet();
const graphicsWatchers=new WeakMap();
export function graphicsLost(device){
 return !device||device.contextLost===true||device.gl?.isContextLost?.()===true;
}
export function portraitBusy(app){return portraitFlights.has(app);}
/** Hold automatic submissions until the caller has settled the real read and
 * released its temporary GPU objects. The pinned AppBase tick fires
 * framerender after update/input callbacks and before checking these flags;
 * a resize or preview callback therefore cannot enqueue another normal frame.
 * The capture's explicit app.render() does not fire framerender. */
export function claimPortrait(app){
 if(!app?.graphicsDevice?.isWebGPU)return ()=>{};
 if(portraitFlights.has(app))return null;
 const autoRender=app.autoRender,renderNextFrame=app.renderNextFrame;
 const hold=()=>{app.autoRender=false;app.renderNextFrame=false;};
 app.on('framerender',hold);
 portraitFlights.add(app);let released=false;hold();
 return ()=>{
  if(released)return;
  released=true;app.off('framerender',hold);
  app.autoRender=autoRender;app.renderNextFrame=renderNextFrame;
  portraitFlights.delete(app);
 };
}
/** Keep the submitted target alive until mapAsync really settles. No timeout race. */
export async function readWebgpuPortrait({device,color,target,camera,data,size}){
 if(!device?.isWebGPU||graphicsLost(device)||!device.wgpu||typeof color?.read!=='function')
  throw new Error('WebGPU portrait device unavailable');
 const native=device.wgpu,previous=device.getRenderTarget();let lost=false;
 const onLost=()=>{lost=true;};
 device.on('devicelost',onLost);device.on('devicerestorefailed',onLost);
 try{
  camera.enabled=false;
  device.setRenderTarget(previous===target?null:previous);
  await color.read(0,0,size,size,{data,immediate:true});
  if(lost||graphicsLost(device)||device.wgpu!==native)throw new Error('WebGPU portrait device changed during readback');
  return data;
 }finally{
  device.off('devicelost',onLost);device.off('devicerestorefailed',onLost);
 }
}
/** CI-only application probe. Never broadcast fake engine events: internal
 * device caches invalidate native resources on devicelost, and only the real
 * recovery pipeline recreates them. This exercises the same app callbacks,
 * not native loss/recovery or cancellation of an in-flight GPU read. */
export function syntheticGraphicsContext(device,phase){
 if(!device?.isWebGPU||graphicsLost(device)||!device.wgpu||!['lost','restored'].includes(phase))
  throw new Error('Unsupported synthetic application lifecycle probe');
 const watchers=[...(graphicsWatchers.get(device)||[])];let notified=0;
 for(const watcher of watchers)if(watcher[phase]())notified++;
 return {scope:'application-only',phase,addressedWatchers:watchers.length,notified};
}
/** Real engine events for WebGPU; preserve the current DOM WebGL path. */
export function watchGraphicsContext({device,canvas,onLost,onRestored=()=>{}}){
 let lost=false,disposed=false;
 const lose=event=>{event?.preventDefault?.();if(disposed||lost)return false;lost=true;onLost();return true;};
 const restore=()=>{if(disposed||!lost)return false;lost=false;onRestored();return true;};
 if(device?.isWebGPU){
  let watchers=graphicsWatchers.get(device);
  if(!watchers){watchers=new Set();graphicsWatchers.set(device,watchers);}
  const watcher={lost:lose,restored:restore};watchers.add(watcher);
  device.on('devicelost',lose);device.on('devicerestorefailed',lose);device.on('devicerestored',restore);
  return ()=>{
   if(disposed)return;disposed=true;watchers.delete(watcher);
   if(!watchers.size)graphicsWatchers.delete(device);
   device.off('devicelost',lose);device.off('devicerestorefailed',lose);device.off('devicerestored',restore);
  };
 }
 canvas.addEventListener('webglcontextlost',lose);canvas.addEventListener('webglcontextrestored',restore);
 return ()=>{if(disposed)return;disposed=true;canvas.removeEventListener('webglcontextlost',lose);canvas.removeEventListener('webglcontextrestored',restore);};
}
/** The factory can legitimately return WebGL2; never label that as WebGPU. */
export async function prepareLabApplication({pc,canvas,requested='webgl2'}){
 if(pc?.version!=='2.24.1'||typeof pc.createGraphicsDevice!=='function'||typeof pc.Application!=='function'||!canvas||
  !['webgpu','webgl2'].includes(requested))throw new Error('Unsupported GFX-09 lab contract');
 const apiAvailable=!!canvas.ownerDocument?.defaultView?.navigator?.gpu;
 const device=await pc.createGraphicsDevice(canvas,{deviceTypes:[requested],alpha:false,antialias:true,preserveDrawingBuffer:false});
 if(!device||!['webgpu','webgl2'].includes(device.deviceType)||
  (device.deviceType==='webgpu')!==(device.isWebGPU===true)||
  (requested==='webgl2'&&device.deviceType!=='webgl2')){
  device?.destroy?.();throw new Error('Unexpected graphics backend');
 }
 let consumed=false,disposed=false;
 const receipt=()=>({requested,actual:device.deviceType,isWebGPU:device.isWebGPU===true,
  fallback:requested==='webgpu'&&device.deviceType!=='webgpu',
  fallbackReason:requested==='webgpu'&&device.deviceType!=='webgpu'?(apiAvailable?'engine-fallback':'api-unavailable'):null,
  consumed,disposed,contextLost:graphicsLost(device)});
 class Application extends pc.Application{
  constructor(target,options={}){
   if(target!==canvas){super(target,options);return;}
   if(consumed||disposed)throw new Error('Prepared world device already consumed or disposed');
   consumed=true;
   try{super(target,{...options,graphicsDevice:device});}
   catch(error){disposed=true;device.destroy();throw error;}
  }
 }
 return Object.freeze({Application,device,receipt,disposeUnclaimed(){
  if(!consumed&&!disposed){disposed=true;device.destroy();}
 }});
}

