/** Explicit laboratory entry only. The released game's PlayCanvas stays intact. */
import * as PC from './vendor/playcanvas.mjs?v=2.24.1-skin-93350c8b';
import {prepareLabApplication} from './runtime.mjs';
export * from './vendor/playcanvas.mjs?v=2.24.1-skin-93350c8b';
const canvas=document.getElementById('game-canvas');
const requested=new URLSearchParams(location.search).get('gfx09')||'webgpu';
const started=performance.now();
const binding=await prepareLabApplication({pc:PC,canvas,requested});
const initializationMs=performance.now()-started;
const events=[],gpuErrors=[];
let native=null;
const captureErrors=()=>{
 if(native===binding.device.wgpu)return;
 native=binding.device.wgpu;
 native?.addEventListener('uncapturederror',event=>{
  gpuErrors.push(String(event.error?.message??event.error));if(gpuErrors.length>16)gpuErrors.shift();
 });
};
captureErrors();
for(const name of ['devicelost','devicerestored','devicerestorefailed'])binding.device.on(name,()=>{
 events.push({kind:name,t:performance.now()});if(events.length>16)events.shift();
 if(name==='devicerestored')captureErrors();
 window.dispatchEvent(new Event('gfx09-backend'));
});
window.addEventListener('pagehide',()=>binding.disposeUnclaimed(),{once:true});
window.__GFX09=()=>{
 const info=binding.device.gpuAdapter?.info;
 return {...binding.receipt(),initializationMs,events:events.slice(),gpuErrors:gpuErrors.slice(),
  adapter:info?Object.fromEntries(['vendor','architecture','device','description','isFallbackAdapter'].map(k=>[k,info[k]??null])):null};
};
window.dispatchEvent(new Event('gfx09-backend'));
export const Application=binding.Application;

/** Main's entry borrows this exact binding; importing the adapter already
 * prepared its device. Never allocate a second device on the same canvas. */
export async function prepareGraphicsApplication({canvas:target,requested:mode=requested}={}){
 if(target!==canvas||mode!==requested)throw new Error('Laboratory prepared device request changed');
 return binding;
}
