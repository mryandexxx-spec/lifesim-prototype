/** GFX-05: bounded color policy on the world camera only.
 * Direct material tone mapping: no extra target, texture, pass or save field.
 * PlayCanvas 2.24.1 exposes the per-camera multiplier on its underlying Camera;
 * isolate that version-pinned dependency here and fall back without mutations.
 */
export const WORLD_COLOR_PROFILE=Object.freeze({
 name:'neutral-v1',dayExposure:1,nightExposure:1.45
});
export function worldColorExposure(daylight){
 if(!Number.isFinite(daylight)||daylight<0||daylight>1)
  throw new RangeError('Expected normalized daylight in [0,1]');
 return WORLD_COLOR_PROFILE.nightExposure+
  (WORLD_COLOR_PROFILE.dayExposure-WORLD_COLOR_PROFILE.nightExposure)*daylight;
}
export function createWorldColorProfile({pc,camera,enabled=true}={}){
 const off=reason=>Object.freeze({update:()=>null,destroy:()=>{},
  status:()=>({enabled:false,reason,profile:'legacy'})});
 if(!enabled)return off('legacy');
 const native=camera?.camera;
 if(pc?.version!=='2.24.1'||!Number.isInteger(pc.TONEMAP_NEUTRAL)||
  camera?.toneMapping!==pc.TONEMAP_LINEAR||camera?.gammaCorrection!==pc.GAMMA_SRGB||
  !native||!Number.isFinite(native.exposureScale)||native.exposureScale<=0)
  return off('unsupported-camera');
 const originalTone=camera.toneMapping,originalScale=native.exposureScale;
 let active=true,lastDaylight=null,lastScale=originalScale;
 camera.toneMapping=pc.TONEMAP_NEUTRAL;
 function update(daylight){
  if(!active)return null;
  const scale=originalScale*worldColorExposure(daylight);
  if(daylight!==lastDaylight){native.exposureScale=scale;lastScale=scale;lastDaylight=daylight;}
  return lastScale;
 }
 function destroy(){
  if(!active)return;
  // Do not overwrite a later owner of either camera setting.
  if(camera.toneMapping===pc.TONEMAP_NEUTRAL)camera.toneMapping=originalTone;
  if(native.exposureScale===lastScale)native.exposureScale=originalScale;
  active=false;
 }
 return Object.freeze({update,destroy,status:()=>({enabled:active,
  profile:active?WORLD_COLOR_PROFILE.name:'legacy',daylight:lastDaylight,
  toneMapping:camera.toneMapping,gammaCorrection:camera.gammaCorrection,
  exposureScale:native.exposureScale})});
}
