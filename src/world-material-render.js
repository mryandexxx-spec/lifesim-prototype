/** GFX-03 R1. Original procedural color maps for the world interior.
 * The two shared mipmapped textures are created once per game boot. No GLB
 * material edits, geometry changes, per-frame allocations or save fields.
 * Color maps use sRGB; gloss is a scalar, not a color-space conversion.
 */
export const SURFACE_TEXTURE_SIZE=128;
export const SURFACE_TEXTURE_BYTES=2*4*Array.from({length:8},(_,i)=>(128>>i)**2).reduce((a,b)=>a+b,0);
export const INTERIOR_FINISHES=Object.freeze({
 floor:.30,line:.22,edge:.20,wall:.09,wall2:.09,trim:.15,
 wood:.25,paleWood:.32,rug:.05,porcelain:.72
});
const tau=2*Math.PI;
const clamp=v=>Math.max(0,Math.min(255,Math.round(v)));
// Integer-frequency periodic functions give seamless repeat filtering.
// Neutral modulation preserves the palette; neither map contains baked lighting.
export function surfacePixels(kind){
 if(!['wood','weave'].includes(kind))throw new TypeError('Unknown surface texture');
 const size=SURFACE_TEXTURE_SIZE,bytes=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=x/size,v=y/size;
  const warp=.43*Math.sin(tau*(v+u))+.28*Math.sin(tau*(2*v-u));
  const grain=Math.sin(tau*7*u+warp);
  const fine=Math.sin(tau*29*u+warp*2+.32*Math.sin(tau*3*v));
  const fleck=Math.sin(tau*(47*u+11*v))*Math.cos(tau*(3*u+37*v));
  const threadU=Math.cos(tau*24*u),threadV=Math.cos(tau*24*v);
  const value=kind==='wood'?244+6*grain+3.8*fine+1.6*fleck:
   244+3*threadU+3*threadV+3*threadU*threadV+1.8*fleck;
  const i=4*(y*size+x);
  bytes[i]=bytes[i+1]=bytes[i+2]=clamp(value);bytes[i+3]=255;
 }
 return bytes;
}
export function createInteriorMaterialPack({pc,device,materials,starterFloor,porcelain,enabled=true}){
 const off=reason=>Object.freeze({enabled:false,reason,textureCount:0,textureBytes:0});
 if(!enabled)return off('legacy');
 if(!device||typeof pc?.Texture!=='function'||!Number.isInteger(pc.PIXELFORMAT_SRGBA8))return off('unsupported');
 const textures=[];
 function texture(kind){
  const t=new pc.Texture(device,{name:'LifeSim GFX03 '+kind,width:SURFACE_TEXTURE_SIZE,height:SURFACE_TEXTURE_SIZE,
   format:pc.PIXELFORMAT_SRGBA8,mipmaps:true,minFilter:pc.FILTER_LINEAR_MIPMAP_LINEAR,
   magFilter:pc.FILTER_LINEAR,addressU:pc.ADDRESS_REPEAT,addressV:pc.ADDRESS_REPEAT});
  textures.push(t);
  const dst=t.lock();dst.set(surfacePixels(kind));t.unlock();
  return t;
 }
 let wood,weave;
 try{wood=texture('wood');weave=texture('weave');}
 catch(e){for(const t of textures)t.destroy();return off('texture-unavailable');}
 const finish=(m,gloss)=>{m.useMetalness=true;m.metalness=0;m.glossInvert=false;m.gloss=gloss;m.update();};
 for(const [key,gloss] of Object.entries(INTERIOR_FINISHES)){
  if(key!=='porcelain'&&materials[key])finish(materials[key],gloss);
 }
 finish(starterFloor,INTERIOR_FINISHES.floor);
 finish(porcelain,INTERIOR_FINISHES.porcelain);
 // Only the known fixed starter floor gets grain. The shared construction
 // floor is left untextured until variable-size UV continuity is qualified.
 starterFloor.diffuseMap=wood;starterFloor.diffuseMapTiling.set(5,3);starterFloor.update();
 materials.rug.diffuseMap=weave;materials.rug.diffuseMapTiling.set(2,2);materials.rug.update();
 return Object.freeze({enabled:true,textureCount:textures.length,textureBytes:SURFACE_TEXTURE_BYTES,
  size:SURFACE_TEXTURE_SIZE});
}
