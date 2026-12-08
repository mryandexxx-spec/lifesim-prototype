// Disposable QA observer. No simulation, renderer or production state writes.
export async function observe(f){
 const pc=await import('playcanvas'),app=pc.Application.getApplication(),root=__A5World.snapshot();
 const actor=id=>id==='alex'?root:id==='mira'?root.otherSim:root.population.residentsById[id].actor;
 const a=actor(f.id),node=app.root.findByName('F2 purchased / '+f.easelId),surface=node?.findByName('H5 paint surface'),camera=app.root.findByName('Camera').camera;
 const visible=e=>{for(let n=e;n;n=n.parent)if(!n.enabled)return false;return true;};
 const vector=v=>[v.x,v.y,v.z];
 function image(n){const c=n?.render?.material?.diffuseMap?.getSource();if(!c?.getContext)return null;const p=c.getContext('2d').getImageData(0,0,c.width,c.height).data,colors=new Set();for(let i=0;i<p.length;i+=32)colors.add((p[i]<<16)|(p[i+1]<<8)|p[i+2]);return {width:c.width,height:c.height,colors:colors.size,url:c.toDataURL('image/png')};}
 function plane(n){
  const mesh=n.render.meshInstances[0].mesh,p=[],normal=[],uv=[];mesh.getPositions(p);mesh.getNormals(normal);mesh.getUvs(0,uv);
  const face=[];for(let i=0;i<normal.length/3;i++)if(normal[3*i+2]<-.99){const w=n.getWorldTransform().transformPoint(new pc.Vec3(...p.slice(i*3,i*3+3))),s=camera.worldToScreen(w);face.push({p:vector(w),screen:vector(s),uv:uv.slice(i*2,i*2+2)});}
  const normalWorld=n.getRotation().transformVector(new pc.Vec3(0,0,-1)),viewer=camera.entity.getPosition().clone().sub(n.getPosition()).normalize();
  return {face,facing:normalWorld.dot(viewer),normal:vector(normalWorld),position:vector(n.getPosition()),scale:vector(n.getLocalScale())};
 }
 const model=['alex','mira'].includes(f.id)?app.root.findByName(f.id==='alex'?'Meshy Alex visual':'Meshy Mira visual')?.children[0]:null;
 const pose=[];function bones(n){if(n.name.startsWith('mixamorig:'))pose.push(...n.getLocalRotation().toArray());for(const c of n.children)bones(c);}if(model)bones(model);
 const legacy=model?{pose,visible:visible(model),meshes:model.findComponents('render').filter(c=>c.enabled&&visible(c.entity)).reduce((n,c)=>n+c.meshInstances.filter(m=>m.visible!==false).length,0)}:null;
 const casNode=app.root.findByName('CAS resident '+f.id);
 const feet=casNode?['foot.L','foot.R'].map(name=>{const bone=casNode.findByName(name);return {name,position:bone?vector(bone.getPosition()):null};}):null;
 const found=[];function visit(n){if(n.name==='H5a hand-held wooden brush'&&visible(n)){const tip=n.findByName('Brush bristles');found.push({position:vector(n.getPosition()),tip:vector(tip.getPosition()),matrix:Array.from(n.getWorldTransform().data)});}for(const c of n.children)visit(c);}visit(app.root);
 const works=a.createdWorks||[],art=works.map(w=>{const n=app.root.findByName('H5a artwork / '+w.id),s=n?.findByName('Finished painted linen');return {id:w.id,visible:!!n&&visible(n),texture:image(s),plane:s?plane(s):null};});
 return {feet,expectedSeed:a.activitySession?(await import('/src/painting.js')).paintingSeedFromSession(a.activitySession.sessionId):null,engine:pc.version,minutes:root.minutes,paused:root.paused,action:a.action,session:a.activitySession,position:a.position,works,otherWorks:['alex','mira','resident_3','resident_4'].filter(id=>id!==f.id).map(id=>[id,actor(id).createdWorks||[]]),market:root.artMarket,credits:root.shop.credits,finance:root.finance,item:root.world.furniture.instances.find(i=>i.instanceId===f.easelId),visual:__LifeSimFurnitureVisualQA()[f.easelId],surface:{enabled:visible(surface),plane:plane(surface),texture:image(surface)},art,brushes:found,rig:__A5World.stats().find(v=>v.id===f.id)||null,legacy,facingFrame:__A5World.facingFrame(f.id)};
}
