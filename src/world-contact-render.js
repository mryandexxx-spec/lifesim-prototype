/** GFX-04: bounded, render-only soft floor contact for grounded residents.
 * A single procedural opacity texture and four reusable planes. Not SSAO or
 * a geometric shadow projection. Never changes an actor, a save or a GLB.
 */
export const CONTACT_LIMIT=4;
export const CONTACT_SIZE=64;
export const CONTACT_TEXTURE_BYTES=4*Array.from({length:7},(_,i)=>(CONTACT_SIZE>>i)**2).reduce((a,b)=>a+b,0);
export const CONTACT_RADIUS=.58;
// Starter floor top .028, authored living rug top .051. A 6mm margin
// clears that thin surface without changing the actor or any furniture.
export const CONTACT_PLANE_Y=.057;
export function contactPixels(){
  const data=new Uint8Array(CONTACT_SIZE*CONTACT_SIZE*4);
  for(let y=0;y<CONTACT_SIZE;y++)for(let x=0;x<CONTACT_SIZE;x++){
    const r=Math.hypot((x+.5)/CONTACT_SIZE*2-1,(y+.5)/CONTACT_SIZE*2-1);
    const t=Math.max(0,1-r);
    const a=Math.round(255*t*t*(3-2*t));
    const i=4*(y*CONTACT_SIZE+x);
    data[i]=data[i+1]=data[i+2]=0;data[i+3]=a;
  }
  return data;
}
// Fail closed for non-floor surfaces and the entire projected footprint.
// Plane clears the authored thin starter rug as well as the floor; this is
// still a floor approximation, not a general receiver for raised objects.
export function contactPose(row,surfaceAt){
  const p=row?.position;
  if(!row?.visible||row.blocked||!p||![p.x,p.y,p.z].every(Number.isFinite)||
     Math.abs(p.y)>.13||(row.action!=null&&row.action!=='move'))return null;
  const r=CONTACT_RADIUS;
  for(const [dx,dz] of [[0,0],[-r,-r],[-r,r],[r,-r],[r,r]]){
    const s=surfaceAt(p.x+dx,p.z+dz);
    if(s?.kind!=='floor'||s.y!==0||s.walkable!==true)return null;
  }
  return {x:p.x,y:CONTACT_PLANE_Y,z:p.z};
}
export function createWorldContactShadows({pc,app,enabled=false,surfaceAt}){
  const off=reason=>Object.freeze({update(){},status:()=>({enabled:false,reason,active:0,textureBytes:0,slots:[]})});
  if(!enabled)return off('disabled');
  if(!app?.graphicsDevice||typeof pc?.Texture!=='function'||!Number.isInteger(pc.PIXELFORMAT_RGBA8)||
     !Number.isInteger(pc.LAYERID_WORLD)||typeof surfaceAt!=='function')return off('unsupported');
  let texture,material;const slots=[];
  try{
    texture=new pc.Texture(app.graphicsDevice,{name:'LifeSim GFX04 contact alpha',width:CONTACT_SIZE,height:CONTACT_SIZE,
      format:pc.PIXELFORMAT_RGBA8,mipmaps:true,minFilter:pc.FILTER_LINEAR_MIPMAP_LINEAR,magFilter:pc.FILTER_LINEAR,
      addressU:pc.ADDRESS_CLAMP_TO_EDGE,addressV:pc.ADDRESS_CLAMP_TO_EDGE});
    texture.lock().set(contactPixels());texture.unlock();
    material=new pc.StandardMaterial();material.name='LifeSim GFX04 contact';
    material.diffuse=new pc.Color(0,0,0);material.useLighting=false;
    material.opacity=.42;material.opacityMap=texture;material.opacityMapChannel='a';
    material.blendType=pc.BLEND_NORMAL;material.depthWrite=false;material.depthTest=true;
    material.cull=pc.CULLFACE_NONE;material.update();
    for(let i=0;i<CONTACT_LIMIT;i++){
      const node=new pc.Entity('GFX04 contact '+i);
      slots.push({node,id:null});node.enabled=false;
      node.addComponent('render',{type:'plane',material,layers:[pc.LAYERID_WORLD],castShadows:false,receiveShadows:false});
      node.setLocalScale(CONTACT_RADIUS*2,1,CONTACT_RADIUS*2);app.root.addChild(node);
    }
  }catch(e){for(const {node} of slots)node.destroy();material?.destroy();texture?.destroy();return off('allocation-failed');}
  function update(rows,blocked=false){
    let i=0;const seen=new Set();
    if(!blocked)for(const row of rows){
      if(i>=CONTACT_LIMIT)break;
      if(typeof row?.id!=='string'||seen.has(row.id))continue;
      const p=contactPose(row,surfaceAt);if(!p)continue;
      seen.add(row.id);const slot=slots[i++];
      slot.id=row.id;slot.node.setPosition(p.x,p.y,p.z);slot.node.enabled=true;
    }
    for(;i<slots.length;i++){slots[i].node.enabled=false;slots[i].id=null;}
  }
  return Object.freeze({update,status:()=>({enabled:true,active:slots.filter(s=>s.node.enabled).length,
    textureBytes:CONTACT_TEXTURE_BYTES,slots:slots.map(({node,id})=>({id,visible:node.enabled,
      position:node.enabled?{x:node.getPosition().x,y:node.getPosition().y,z:node.getPosition().z}:null}))})});
}
