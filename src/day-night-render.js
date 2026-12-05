/** Render-only lighting adapter. Reuses four Color buffers and existing lights.
 * GFX-02 adds one bounded directional shadow map in the enhanced profile.
 * The legacy profile is byte-equivalent in its lighting outputs. No save writes,
 * new scene entities or changes to the calendar/automatic lamp policy.
 * Import-free of PlayCanvas so the lighting policy can be tested independently.
 */
import {sampleWorldLighting} from './day-night-cycle.js';

// Count meshes, not entities: a multi-material character can submit several
// shadow draws. Restrict only the world layer, never a borrowed CAS layer.
export const WORLD_SHADOW_MESH_BUDGET=24;
function shadowPriority(component,meshes){
  if(meshes.some(m=>m.skinInstance))return 0;
  let furniture=false,important=false;
  for(let n=component.entity;n;n=n.parent){
    const name=n.name||'';
    if(/^(?:Meshy (?:Alex|Mira) visual|CAS resident )/.test(name))return 0;
    if(/^(?:back wall|left wall|F5(?:-B\.3 original)? structural wall|F5 (?:starter|legacy) (?:front|right) up)$/.test(name))return 1;
    if(/^(?:F1 furniture \/ |Meshy furniture )/.test(name)){
      furniture=true;if(/sofa|bed|table|chair|seat/i.test(name))important=true;
    }
  }
  return furniture?(important?2:3):Infinity;
}
export function createWorldShadowBudget(worldLayer,limit=WORLD_SHADOW_MESH_BUDGET){
  if(!Number.isInteger(worldLayer)||!Number.isInteger(limit)||limit<1)
    throw new TypeError('Expected world layer and positive mesh budget');
  const originals=new WeakMap();
  let status={limit,selected:0,eligible:0};
  function apply(components){
    const rows=[];
    for(const c of components){
      if(!c.enabled||!c.entity?.enabled||!c.layers?.includes(worldLayer))continue;
      const meshes=c.meshInstances??c.model?.meshInstances??[];
      if(!meshes.length)continue;
      if(!originals.has(c))originals.set(c,c.castShadows===true&&meshes.every(m=>m.castShadow===true));
      // Do not turn originally excluded meshes into casters.
      const priority=originals.get(c)?shadowPriority(c,meshes):Infinity;
      rows.push({c,count:meshes.length,priority});
    }
    const candidates=rows.filter(r=>Number.isFinite(r.priority)).sort((a,b)=>a.priority-b.priority);
    const chosen=new Set();let selected=0;
    for(const r of candidates){
      if(selected+r.count>limit)continue;
      chosen.add(r.c);selected+=r.count;
    }
    for(const {c} of rows){
      const enabled=chosen.has(c);
      if(c.castShadows!==enabled)c.castShadows=enabled;
    }
    status={limit,selected,eligible:candidates.reduce((n,r)=>n+r.count,0)};
    return status;
  }
  return Object.freeze({apply,status:()=>({...status})});
}


export function createDayNightRenderer({scene,sun,fill,camera,Color,profile='legacy',shadowType=null}){
  if(!scene||!sun?.light||!fill?.light||!camera?.camera||typeof Color!=='function')
    throw new TypeError('Expected existing scene, Sun, Fill, camera, and Color constructor');
  const ambient=new Color(),sunColor=new Color(),fillColor=new Color(),sky=new Color();
  const setColor=(target,rgb)=>target.set(rgb[0],rgb[1],rgb[2]);
  if(!['legacy','enhanced'].includes(profile))throw new TypeError('Unknown world lighting profile');
  const enhanced=profile==='enhanced',shadowAvailable=enhanced&&Number.isInteger(shadowType);
  let lastMinutes=null,lastAnchor=null,snapshot=null,updates=0;
  let nearView=true,lit=false,shadowEnabled=false;
  if(shadowAvailable){
    sun.light.castShadows=false;
    sun.light.shadowType=shadowType;
    sun.light.shadowResolution=1024;
    sun.light.shadowDistance=32;
    sun.light.shadowBias=.035;
    sun.light.normalOffsetBias=.018;
    sun.light.numCascades=1;
  }
  function applyShadow(){
    const next=shadowAvailable&&nearView&&lit;
    if(next!==shadowEnabled){sun.light.castShadows=next;shadowEnabled=next;}
  }
  function setViewDistance(distance){
    if(!Number.isFinite(distance)||distance<=0)return;
    // Hysteresis prevents repeated allocation/enable changes near zoom boundary.
    nearView=nearView?distance<=30:distance<=26;
    applyShadow();
  }
  function update(calendar,minutes){
    // A saved date can be edited without a game tick, so the anchor participates
    // in memoization. All other old game state stays completely untouched.
    if(minutes===lastMinutes&&calendar?.startCivilDate===lastAnchor)return snapshot;
    const next=sampleWorldLighting(calendar,minutes);
    const day=next.normalizedDaylight;
    if(enhanced){
      // Reduce flat ambient during daylight; lift cool night illumination
      // without changing the existing time-of-day color relationships.
      const offset=.09*(1-day)-.13*day;
      ambient.set(...next.ambientColor.map(v=>Math.max(0,Math.min(1,v+offset))));
      // The key stays warm; neutralize a little blue in the fill at night.
      fillColor.set(next.fillColor[0]+.09*(1-day),next.fillColor[1]+.05*(1-day),next.fillColor[2]);
    }else{
      setColor(ambient,next.ambientColor);setColor(fillColor,next.fillColor);
    }
    setColor(sunColor,next.sunlightColor);
    setColor(sky,next.backdropColor);

    scene.ambientLight=ambient;
    sun.light.color=sunColor;
    sun.light.intensity=next.sunlightIntensity*(enhanced?1.08:1);
    sun.setEulerAngles(next.sunPitch,next.sunYaw,0);
    fill.light.color=fillColor;
    fill.light.intensity=next.fillIntensity*(enhanced?1.48-.72*day:1);
    // Shadow-free night and wide lot view; one key light, no shadowed lamps.
    lit=lit?next.sunlightIntensity>=.14:next.sunlightIntensity>=.22;
    applyShadow();
    camera.camera.clearColor=sky;
    // Do not mutate floor-lamp on/off states or special romantic-scene lights.
    snapshot=next;lastMinutes=minutes;lastAnchor=calendar.startCivilDate;updates++;
    return snapshot;
  }
  return Object.freeze({update,setViewDistance,getSnapshot:()=>snapshot,getUpdateCount:()=>updates,
    lightingStatus:()=>({profile,shadowAvailable,shadowEnabled,nearView,lit})});
}
