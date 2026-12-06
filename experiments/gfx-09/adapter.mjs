/** CI-only importmap adapter: the ordinary archived index stays unchanged. */
import * as PC from '../vendor/playcanvas.mjs?v=2.24.1-skin-93350c8b';
import {prepareLabApplication,portraitBusy,syntheticGraphicsContext} from './runtime.mjs';
export * from '../vendor/playcanvas.mjs?v=2.24.1-skin-93350c8b';
const canvas=document.getElementById('game-canvas');
const requested=new URLSearchParams(location.search).get('gfx09')||'webgl2';
const started=performance.now();
const binding=await prepareLabApplication({pc:PC,canvas,requested});
const initializationMs=performance.now()-started;
const events=[],gpuErrors=[];
const record=(kind,detail={})=>{events.push({kind,t:performance.now(),...detail});if(events.length>32)events.shift();};
for(const name of ['devicelost','devicerestored','devicerestorefailed'])binding.device.on(name,()=>record(name));
let native=null;
const captureErrors=()=>{
 if(native===binding.device.wgpu)return;
 native=binding.device.wgpu;
 native?.addEventListener('uncapturederror',event=>{gpuErrors.push(String(event.error?.message??event.error));if(gpuErrors.length>32)gpuErrors.shift();});
};
captureErrors();binding.device.on('devicerestored',captureErrors);

// Observe the first failed readback boundary without changing render/read order.
// These bounded receipts are diagnostics, not performance or hardware evidence.
const reads=[],manualRenders=[],samples=[],queueProbes=[];
let renderCount=0,activeRender=null,lastRender=null;
const state=()=>{const d=binding.device,a=PC.Application.getApplication();return {
 t:performance.now(),frame:a?.frame??null,autoRender:a?.autoRender??null,
 renderNextFrame:a?.renderNextFrame??null,inFrameUpdate:a?._inFrameUpdate??null,
 renderVersion:d.renderVersion??null,submitVersion:d.submitVersion??null,
 insideRenderPass:d.insideRenderPass??null,commandEncoder:!!d.commandEncoder,
 commandBuffers:d.commandBuffers?.length??null,target:d.getRenderTarget()?.name??null,
 visibility:document.visibilityState
};};
const originalRender=binding.Application.prototype.render;
binding.Application.prototype.render=function(...args){
 const row={n:++renderCount,manual:!this._inFrameUpdate,portraitBusy:portraitBusy(this),start:state()};
 activeRender=row;
 try{return originalRender.apply(this,args);}
 finally{
  row.end=state();lastRender=row;activeRender=null;
  if(row.manual){manualRenders.push(row);if(manualRenders.length>24)manualRenders.shift();}
 }
};
if(binding.device.isWebGPU){
 const originalRead=binding.device.readBuffer;
 binding.device.readBuffer=function(stagingBuffer,size,data,immediate){
  if(!(immediate&&size===65536))return originalRead.call(this,stagingBuffer,size,data,immediate);
  const buffer=stagingBuffer.buffer;
  const row={id:reads.length+1,size,immediate,start:state(),status:'calling',buffer};
  reads.push(row);if(reads.length>24)reads.shift();
  const promise=originalRead.call(this,stagingBuffer,size,data,immediate);
  row.submitted=state();row.status='pending';row.mapStateAtCall=buffer.mapState;
  this.wgpu.queue.onSubmittedWorkDone().then(
   ()=>{row.queueDone=state();},
   error=>{row.queueError=String(error);row.queueDone=state();}
  );
  return promise.then(
   value=>{row.status='resolved';row.settled=state();return value;},
   error=>{row.status='rejected';row.error=String(error);row.settled=state();throw error;}
  );
 };
}
let pendingQueue=null;
const sampleTimer=setInterval(()=>{
 samples.push({...state(),renderCount});if(samples.length>64)samples.shift();
 if(binding.device.isWebGPU&&(!pendingQueue||pendingQueue.status!=='pending')){
  const row={start:state(),status:'pending'};pendingQueue=row;queueProbes.push(row);
  if(queueProbes.length>24)queueProbes.shift();
  binding.device.wgpu.queue.onSubmittedWorkDone().then(
   ()=>{row.status='resolved';row.done=state();},
   error=>{row.status='rejected';row.error=String(error);row.done=state();}
  );
 }
},1000);
const diagnostics=()=>({
 renderCount,activeRender,lastRender,manualRenders:manualRenders.slice(),samples:samples.slice(),
 reads:reads.map(({buffer,...row})=>({...row,mapState:buffer.mapState})),
 queueProbes:queueProbes.slice()
});
window.addEventListener('pagehide',()=>clearInterval(sampleTimer),{once:true});
window.addEventListener('pagehide',()=>binding.disposeUnclaimed(),{once:true});
window.__GFX09=()=>{const info=binding.device.gpuAdapter?.info;return {
 ...binding.receipt(),initializationMs,events:events.slice(),gpuErrors:gpuErrors.slice(),diagnostics:diagnostics(),
 adapter:info?Object.fromEntries(['vendor','architecture','device','description','isFallbackAdapter'].map(k=>[k,info[k]??null])):null
};};
export const Application=binding.Application;

/** CI diagnostics only: application callbacks, never engine/native GPU loss. */
window.__GFX09WaitGpu=async()=>{await binding.device.wgpu?.queue.onSubmittedWorkDone();};
const probeContext=phase=>{
 const receipt=syntheticGraphicsContext(binding.device,phase);
 record('synthetic-application-'+phase,receipt);return receipt;
};
window.__GFX09SyntheticLoss=()=>probeContext('lost');
window.__GFX09SyntheticRestore=()=>probeContext('restored');

