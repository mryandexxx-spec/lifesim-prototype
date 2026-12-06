/** Shared graphics ownership. No simulation, preferences or save writes. */
const portraitFlights=new WeakSet();
const webgpuLosses=new WeakSet();

/** A WebGPU session requires an explicit restart after any native loss.
 * Engine restoration must not silently resume an unverified game session. */
export function graphicsLost(device){
 if(!device)return true;
 const lost=device.contextLost===true||device.gl?.isContextLost?.()===true;
 if(device.isWebGPU&&lost)webgpuLosses.add(device);
 return lost||webgpuLosses.has(device);
}
export function portraitBusy(app){return portraitFlights.has(app);}

/** Hold automatic submissions until the caller has settled the real read and
 * released its temporary GPU objects. The pinned AppBase tick fires
 * framerender after update/input callbacks and before checking these flags.
 * The capture's explicit app.render() does not fire framerender. */
export function claimPortrait(app){
 if(!app?.graphicsDevice?.isWebGPU)return ()=>{};
 if(graphicsLost(app.graphicsDevice)||portraitFlights.has(app))return null;
 const autoRender=app.autoRender,renderNextFrame=app.renderNextFrame;
 const hold=()=>{app.autoRender=false;app.renderNextFrame=false;};
 app.on('framerender',hold);
 portraitFlights.add(app);let released=false;hold();
 return ()=>{
  if(released)return;
  released=true;app.off('framerender',hold);
  if(graphicsLost(app.graphicsDevice))hold();
  else{app.autoRender=autoRender;app.renderNextFrame=renderNextFrame;}
  portraitFlights.delete(app);
 };
}

/** Observe both the engine and its actual native device. PlayCanvas 2.24.1
 * excludes native reason=destroyed from its restoration path, so engine
 * events alone are insufficient. No synthetic engine events are emitted.
 * Disposing a watcher suppresses late native promise callbacks. */
export function watchGraphicsContext({device,canvas,onLost,onRestored=()=>{}}){
 let lost=false,disposed=false;
 const lose=event=>{
  event?.preventDefault?.();
  if(disposed||lost)return;
  lost=true;if(device?.isWebGPU)webgpuLosses.add(device);
  onLost();
 };
 if(device?.isWebGPU){
  device.on('devicelost',lose);device.on('devicerestorefailed',lose);
  const native=device.wgpu;
  if(typeof native?.lost?.then==='function')native.lost.then(lose,lose);
  if(graphicsLost(device))lose();
  return ()=>{
   if(disposed)return;disposed=true;
   device.off('devicelost',lose);device.off('devicerestorefailed',lose);
  };
 }
 const restore=()=>{if(disposed||!lost)return;lost=false;onRestored();};
 canvas.addEventListener('webglcontextlost',lose);canvas.addEventListener('webglcontextrestored',restore);
 if(device&&graphicsLost(device))lose();
 return ()=>{if(disposed)return;disposed=true;canvas.removeEventListener('webglcontextlost',lose);canvas.removeEventListener('webglcontextrestored',restore);};
}

/** Keep the submitted target alive until mapAsync really settles. No timeout
 * or device-loss race may release resources still owned by the real read. */
export async function readWebgpuPortrait({device,color,target,camera,data,size}){
 if(!device?.isWebGPU||graphicsLost(device)||!device.wgpu||typeof color?.read!=='function')
  throw new Error('WebGPU portrait device unavailable');
 const native=device.wgpu,previous=device.getRenderTarget();let lost=false;
 const stop=watchGraphicsContext({device,onLost:()=>{lost=true;}});
 try{
  camera.enabled=false;
  device.setRenderTarget(previous===target?null:previous);
  await color.read(0,0,size,size,{data,immediate:true});
  if(device.wgpu!==native)webgpuLosses.add(device);
  if(lost||graphicsLost(device))throw new Error('WebGPU portrait device changed during readback');
  return data;
 }finally{stop();}
}

/** The engine may select WebGL2 when WebGPU is unavailable. Report its actual
 * backend and hand the prepared device to exactly one world Application. */
export async function prepareGraphicsApplication({pc,canvas,requested='webgl2'}){
 if(pc?.version!=='2.24.1'||typeof pc.createGraphicsDevice!=='function'||typeof pc.Application!=='function'||!canvas||
  !['webgpu','webgl2'].includes(requested))throw new Error('Unsupported graphics runtime contract');
 const apiAvailable=!!canvas.ownerDocument?.defaultView?.navigator?.gpu;
 const device=await pc.createGraphicsDevice(canvas,{deviceTypes:[requested],alpha:false,antialias:true,preserveDrawingBuffer:false});
 if(!device||!['webgpu','webgl2'].includes(device.deviceType)||
  (device.deviceType==='webgpu')!==(device.isWebGPU===true)||
  (requested==='webgl2'&&device.deviceType!=='webgl2')){
  device?.destroy?.();throw new Error('Unexpected graphics backend');
 }
 let consumed=false,disposed=false;
 const stopPreparedLoss=device.isWebGPU?watchGraphicsContext({device,canvas,onLost:()=>{}}):()=>{};
 const receipt=()=>({requested,actual:device.deviceType,isWebGPU:device.isWebGPU===true,
  fallback:requested==='webgpu'&&device.deviceType!=='webgpu',
  fallbackReason:requested==='webgpu'&&device.deviceType!=='webgpu'?(apiAvailable?'engine-fallback':'api-unavailable'):null,
  consumed,disposed,contextLost:graphicsLost(device),restartRequired:device.isWebGPU===true&&graphicsLost(device)});
 function disposeUnclaimed(){
  if(consumed||disposed)return;
  disposed=true;stopPreparedLoss();device.destroy();
 }
 class Application extends pc.Application{
  constructor(target,options={}){
   if(target!==canvas){super(target,options);return;}
   if(consumed||disposed)throw new Error('Prepared world device already consumed or disposed');
   if(graphicsLost(device)){disposeUnclaimed();throw new Error('Prepared graphics device lost before Application construction');}
   consumed=true;
   try{super(target,{...options,graphicsDevice:device});}
   catch(error){disposed=true;stopPreparedLoss();try{device.destroy();}catch{}throw error;}
   this.once('destroy',()=>{disposed=true;stopPreparedLoss();});
  }
 }
 return Object.freeze({Application,device,receipt,disposeUnclaimed});
}
