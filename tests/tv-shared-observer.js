// Disposable browser observer; no game state or render writes.
export async function observe(f){
 const pc=await import('playcanvas'),app=pc.Application.getApplication();
 const root=window.__A5World.snapshot(),a=f.id==='alex'?root:f.id==='mira'?root.otherSim:root.population.residentsById[f.id].actor;
 const n=(app.root.findByName('F2 purchased / '+f.tvId)||app.root.findByName('F1 furniture / '+f.tvId)),screen=n?.findByName('tv program'),camera=app.root.findByName('Camera')?.camera;
 if(!screen||!camera)throw Error('missing real screen/camera');
 const mesh=screen.render.meshInstances[0].mesh,p=[],normal=[],uv=[];mesh.getPositions(p);mesh.getNormals(normal);mesh.getUvs(0,uv);
 const front=[];for(let i=0;i<normal.length/3;i++)if(normal[3*i+2]>.99)front.push({p:p.slice(3*i,3*i+3),uv:uv.slice(2*i,2*i+2)});
 const worldNormal=screen.getRotation().transformVector(new pc.Vec3(0,0,1));
 const transform=v=>screen.getWorldTransform().transformPoint(new pc.Vec3(...v));
 const project=v=>{const s=camera.worldToScreen(transform(v));return [s.x,s.y,s.z];};
 const centre=screen.getPosition(),viewer=camera.entity.getPosition().clone().sub(centre).normalize();
 const source=screen.render.material.diffuseMap?.getSource();
 const texture=source?.getContext?{width:source.width,height:source.height,url:source.toDataURL('image/png')}:null;
 const owner=['alex','mira'].includes(f.id)?app.root.findByName(f.id==='alex'?'Meshy Alex visual':'Meshy Mira visual')?.children?.[0]:null;
 const visible=e=>{for(let n=e;n;n=n.parent)if(!n.enabled)return false;return true;};
 const boneRows=[];const walk=e=>{if(e.name.startsWith('mixamorig:')){const q=e.getLocalRotation();boneRows.push(...[q.x,q.y,q.z,q.w]);}for(const c of e.children)walk(c);};if(owner)walk(owner);
 const legacy=owner?{meshes:owner.findComponents('render').filter(c=>c.enabled&&visible(c.entity)).reduce((n,c)=>n+c.meshInstances.filter(m=>m.visible!==false).length,0),pose:boneRows,clip:owner.anim?.baseLayer?.activeState??null}:null;
 return {engine:pc.version,minutes:root.minutes,paused:root.paused,action:a.action,position:a.position,fun:a.needs.fun,
  visual:window.__LifeSimFurnitureVisualQA()[f.tvId],other:window.__LifeSimFurnitureVisualQA()['home-tv-1'],
  enabled:screen.enabled,colour:[screen.render.material.diffuse.r,screen.render.material.diffuse.g,screen.render.material.diffuse.b],texture,
  front,normal:[worldNormal.x,worldNormal.y,worldNormal.z],facing:worldNormal.dot(viewer),
  corners:[[-.5,-.5,.5],[.5,-.5,.5],[.5,.5,.5],[-.5,.5,.5]].map(project),
  rig:window.__A5World.stats().find(r=>r.id===f.id)||null,legacy,facingFrame:window.__A5World.facingFrame(f.id),
  legacySeat:['alex','mira'].includes(f.id)?window.__LifeSimOutdoorSeatQA(f.id):null,
  broadcast:window.__LifeSimSportsScreenStats?.(),item:root.world.furniture.instances.find(i=>i.instanceId===f.tvId),credits:root.shop.credits};
}
