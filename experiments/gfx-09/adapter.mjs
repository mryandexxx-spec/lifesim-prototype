/** CI-only importmap adapter: the ordinary archived index stays unchanged. */
import * as PC from '../vendor/playcanvas.mjs?v=2.24.1-skin-93350c8b';
import {prepareLabApplication} from './runtime.mjs';
export * from '../vendor/playcanvas.mjs?v=2.24.1-skin-93350c8b';
const canvas=document.getElementById('game-canvas');
const requested=new URLSearchParams(location.search).get('gfx09')||'webgl2';
const started=performance.now();
const binding=await prepareLabApplication({pc:PC,canvas,requested});
const initializationMs=performance.now()-started;
const events=[],gpuErrors=[];
const record=kind=>{events.push({kind,t:performance.now()});if(events.length>32)events.shift();};
for(const name of ['devicelost','devicerestored','devicerestorefailed'])binding.device.on(name,()=>record(name));
let native=null;
const captureErrors=()=>{
 if(native===binding.device.wgpu)return;
 native=binding.device.wgpu;
 native?.addEventListener('uncapturederror',event=>{gpuErrors.push(String(event.error?.message??event.error));if(gpuErrors.length>32)gpuErrors.shift();});
};
captureErrors();binding.device.on('devicerestored',captureErrors);
window.addEventListener('pagehide',()=>binding.disposeUnclaimed(),{once:true});
window.__GFX09=()=>{const info=binding.device.gpuAdapter?.info;return {
 ...binding.receipt(),initializationMs,events:events.slice(),gpuErrors:gpuErrors.slice(),
 adapter:info?Object.fromEntries(['vendor','architecture','device','description','isFallbackAdapter'].map(k=>[k,info[k]??null])):null
};};
export const Application=binding.Application;

/** CI diagnostics only. Synthetic engine events do not prove native GPU recovery. */
window.__GFX09WaitGpu=async()=>{await binding.device.wgpu?.queue.onSubmittedWorkDone();};
window.__GFX09SyntheticLoss=()=>{record('synthetic-loss-request');binding.device.fire('devicelost');};
window.__GFX09SyntheticRestore=()=>{record('synthetic-restore-request');binding.device.fire('devicerestored');};
