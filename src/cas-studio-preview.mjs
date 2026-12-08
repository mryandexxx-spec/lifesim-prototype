/** Same-document owned preview on one borrowed game app/runtime. */
import {graphicsLost} from './graphics-runtime.mjs';
import {makeDressingRoom} from './cas-studio-room.mjs';
import {createStudioNativeScope} from './cas-studio-native-scope.mjs';
import {createStudioAppearanceSession,studioAppearanceReduce as reduce} from './cas-studio-session.mjs';
import {A5_MOTION_CLIPS} from './a5-world-motion-policy.mjs';
import {studioRecipeKey} from './cas-studio-creator-model.mjs';
import {faceAxes,FACE_RANGES} from './appearance-recipe.mjs';
import {captureCasPortraitCanvas} from './cas-portrait-capture.mjs';
import {createStudioReactionController} from './cas-studio-reactions.mjs';
const components=n=>[...n.findComponents('render'),...n.findComponents('model')];
function modelBounds(node){
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];let count=0;
 for(const c of components(node))for(const mi of c.meshInstances||[]){
  if(!mi.skinInstance)continue;const lo=mi.aabb.getMin(),hi=mi.aabb.getMax(),a=[lo.x,lo.y,lo.z],b=[hi.x,hi.y,hi.z];
  if(![...a,...b].every(Number.isFinite))continue;
  for(let i=0;i<3;i++){min[i]=Math.min(min[i],a[i]);max[i]=Math.max(max[i],b[i])}count++;
 }
 const h=max[1]-min[1];return count&&h>.8&&h<3?{min,max,h}:null;
}
const corners=b=>{const out=[];for(const x of [b.min[0],b.max[0]])for(const y of [b.min[1],b.max[1]])for(const z of [b.min[2],b.max[2]])out.push([x,y,z]);return out};
const pose={x:0,y:0,z:0,yaw:0},actor={action:null};
// Mobile viewport updates can temporarily change the dialog and canvas in
// different frames. Keep the last valid camera rect; reject a persistent
// mismatch rather than destroying the session on the first transient sample.
// The deadline belongs to the whole invalid interval, not each new rect.
export function createStudioLayoutGate(maxWaitMs=1500){
 if(!Number.isFinite(maxWaitMs)||maxWaitMs<=0)throw new TypeError('Invalid studio layout deadline');
 let invalidSince=null;
 const values=r=>[r.left,r.top,r.width,r.height];
 return Object.freeze({
  pending:()=>invalidSince!==null,
  sample(stage,canvas,now){
   const sv=values(stage),cv=values(canvas);
   if(!Number.isFinite(now)||![...sv,...cv].every(Number.isFinite)||sv[2]<0||sv[3]<0||cv[2]<0||cv[3]<0)throw Error('Invalid studio layout geometry');
   if(stage.width>0&&stage.height>0&&canvas.width>0&&canvas.height>0){
    const x=(stage.left-canvas.left)/canvas.width,y=(canvas.top+canvas.height-stage.top-stage.height)/canvas.height,w=stage.width/canvas.width,h=stage.height/canvas.height;
    if(x>=-.002&&y>=-.002&&x+w<=1.002&&y+h<=1.002){
     const left=Math.max(0,x),bottom=Math.max(0,y),right=Math.min(1,x+w),top=Math.min(1,y+h);
     if(right>left&&top>bottom){
      invalidSince=null;
      return [left,bottom,right-left,top-bottom];
     }
    }
   }
   invalidSince??=now;
   if(now-invalidSince>=maxWaitMs)throw Error('Studio stage outside game canvas after layout settle: '+JSON.stringify({stage:sv,canvas:cv,elapsed:now-invalidSince}));
   return null;
  }
 });
}
const frameLayoutKey=(s,c)=>[s.left,s.top,s.width,s.height,c.left,c.top,c.width,c.height].join(':');
export function createStudioPreview({pc,app,runtime,scope,stage,initial,resume=null,namespace,enableMorph=false,onState=()=>{},onFault=()=>{}}){
 let liveDraft=null,liveDraftAxis=null;
 let state=createStudioAppearanceSession(initial,resume?.history??[]),active=null,candidate=null,disposed=false,room=null,layer,root,camera,backdrop;
 let yaw=resume?.camera?.yaw??15,focus=resume?.camera?.focus??'body',viewKey='',rendered=0,lastRender=null,contactBones=null;
 const doc=stage.ownerDocument,canvas=app.graphicsDevice.canvas,composition=app.scene.layers;
 const layoutGate=createStudioLayoutGate();
 const media=doc.defaultView.matchMedia('(prefers-reduced-motion: reduce)'),reactions=createStudioReactionController();
 const reactionsAllowed=()=>!media.matches&&!doc.hidden&&!disposed&&!scope.signal.aborted&&!graphicsLost(app.graphicsDevice);
 const reactionReady=()=>!!active&&!liveDraft&&!candidate&&!state.pending&&!state.error&&reactionsAllowed();
 const native=createStudioNativeScope(runtime,{namespace,drain:()=>runtime.whenIdle()});
 scope.own('studio-layer',()=>{if(layer)composition.remove(layer)});
 scope.own('room-materials',()=>room?.release());
 scope.own('studio-root',()=>root?.destroy());
 scope.own('native-rows',()=>native.dispose());
 layer=new pc.Layer({name:'CAS Studio '+namespace});composition.push(layer);
 root=new pc.Entity('CAS Studio '+namespace,app);app.root.addChild(root);
 backdrop=new pc.Entity('Portrait backdrop',app);root.addChild(backdrop);
 room=makeDressingRoom(pc,app,root,backdrop);
 function assignLayer(node){for(const c of components(node))c.layers=[layer.id]}
 assignLayer(root);
 camera=new pc.Entity('Studio camera',app);
 camera.addComponent('camera',{layers:[layer.id],clearColor:new pc.Color(.82,.85,.82),fov:36,nearClip:.03,farClip:25,aspectRatioMode:pc.ASPECT_MANUAL});root.addChild(camera);
 function light(name,color,intensity,euler,shadow=false){
  const e=new pc.Entity(name,app);root.addChild(e);
  e.addComponent('light',{type:'directional',layers:[layer.id],color:new pc.Color(...color),intensity,castShadows:shadow,shadowType:pc.SHADOW_PCF5_32F,shadowResolution:1024,shadowDistance:8,shadowBias:.035,normalOffsetBias:.018});e.setEulerAngles(...euler);
 }
 light('Soft overhead daylight',[1,.97,.93],1.12,[32,-35,0],true);light('Broad neutral fill',[.95,.98,1],.54,[65,46,0]);light('Gentle rim',[1,.98,.93],.44,[55,155,0]);
 function headTarget(b){
  const p=active&&runtime.headPosition(active.handle.id)?.position;
  return p&&[p.x,p.y,p.z].every(Number.isFinite)?[p.x,p.y+.045,p.z]:[(b.min[0]+b.max[0])/2,b.min[1]+b.h*.85,(b.min[2]+b.max[2])/2];
 }
 function frameCamera(){
  if(graphicsLost(app.graphicsDevice))return;
  const s=stage.getBoundingClientRect(),c=canvas.getBoundingClientRect();
  const rect=layoutGate.sample(s,c,doc.defaultView.performance.now());
  if(!rect){
   // A previous frame is no longer a valid creation/portrait witness.
   // Do not install an invalid rect or mark the new layout rendered.
   if(lastRender){lastRender=null;notify()}
   return false;
  }
  camera.camera.rect=new pc.Vec4(...rect);
  const aspect=s.width/s.height;camera.camera.aspectRatio=aspect;
  const b=active?.bounds??{min:[-.4,0,-.2],max:[.4,1.8,.2],h:1.8};
  const a=yaw*Math.PI/180,sn=Math.sin(a),cs=Math.cos(a),tan=Math.tan(camera.camera.fov*Math.PI/360);
  let target=[(b.min[0]+b.max[0])/2,b.min[1]+b.h*.51,(b.min[2]+b.max[2])/2],distance;
  if(focus==='face'){target=headTarget(b);distance=Math.max(b.h*.18/tan,b.h*.14/(tan*aspect))+.16}
  else distance=Math.max(...corners(b).map(([x,y,z])=>{const dx=x-target[0],dy=y-target[1],dz=z-target[2];return sn*dx+cs*dz+Math.max(Math.abs(dy)/(tan*.91),Math.abs(cs*dx-sn*dz)/(tan*aspect*.91))}))+.025;
  camera.setPosition(target[0]+sn*distance,target[1],target[2]+cs*distance);camera.lookAt(...target);backdrop.setEulerAngles(0,yaw,0);
  app.renderNextFrame=true;viewKey=frameLayoutKey(s,c);return true;
 }
 function resize(){const s=stage.getBoundingClientRect(),c=canvas.getBoundingClientRect();if(layoutGate.pending()||frameLayoutKey(s,c)!==viewKey)frameCamera()}
 function receipt(){return {ready:!!active&&!state.pending&&!graphicsLost(app.graphicsDevice),appearance:state.committed,pending:state.pending?.ticket??null,error:state.error,history:state.history.length,rows:native.stats(),owned:native.state(),camera:{yaw,focus},rendered,lastRender,room:room?.receipt(),deviceAlive:!graphicsLost(app.graphicsDevice),layerId:layer.id,reaction:reactions.state(),reactionsAllowed:reactionReady(),liveDraft:liveDraft?.slice()??null,liveDraftAxis}}
 function notify(){onState(receipt())}
 function updateRig(r,dt,paused){
  const before=reactions.state();
  const clip=r===active?reactions.select(before.busy?runtime.locomotionTrace(r.handle.id):null,!paused&&reactionReady()):null;
  native.update(r.handle,pose,actor,r.recipe,paused||doc.hidden||media.matches,Math.min(.1,dt),null,{clip:A5_MOTION_CLIPS.idle,studioPreview:true,studioMorph:enableMorph,studioReaction:clip},null);
  const after=reactions.state();if(before.clip!==after.clip||before.busy!==after.busy)notify();
 }
 function interrupt(){if(disposed||scope.signal.aborted||graphicsLost(app.graphicsDevice))return;reactions.interrupt();if(active&&!candidate){updateRig(active,0,false);app.renderNextFrame=true;notify()}}
 function wave(){if(!reactionReady()||!reactions.begin('wave',true))return false;if(focus!=='body'){focus='body';frameCamera()}app.renderNextFrame=true;notify();return true}
 const onMedia=()=>{if(disposed||scope.signal.aborted||graphicsLost(app.graphicsDevice))return;if(media.matches)reactions.select(null,false);if(active&&!candidate)updateRig(active,0,false);app.renderNextFrame=true;notify()};
 media.addEventListener('change',onMedia);scope.own('studio-reduced-motion',()=>media.removeEventListener('change',onMedia));
 function contacts(){
  if(!active)return;
  if(!contactBones){const found=new Map();for(const c of components(active.node))for(const mi of c.meshInstances||[])for(const b of mi.skinInstance?.bones||[])if(b)found.set(b.name,b);contactBones=['foot.L','foot.R'].map(n=>found.get(n));if(contactBones.some(b=>!b)){contactBones=null;return}}
  room.placeContacts(contactBones.map(b=>b.getPosition()));
 }
 function frame(dt){
  if(disposed||scope.signal.aborted||graphicsLost(app.graphicsDevice))return;
  try{resize();if(active){
   updateRig(active,dt,!!candidate);contacts();
  }}catch(e){onFault(e)}
 }
 function postrender(){
  if(disposed||scope.signal.aborted||graphicsLost(app.graphicsDevice))return;rendered++;if(!active)return;
  const s=stage.getBoundingClientRect(),c=canvas.getBoundingClientRect();
  if(layoutGate.pending()||frameLayoutKey(s,c)!==viewKey){if(lastRender){lastRender=null;notify()}return;}
  const project=v=>{const p=camera.camera.worldToScreen(new pc.Vec3(...v),undefined,c.width,c.height);return [p.x+c.left-s.left,p.y+c.top-s.top]};
  const pts=corners(active.bounds).map(project);
  const priorKey=lastRender?.recipeKey;
  lastRender={recipeKey:liveDraft?null:active.recipeKey,frame:rendered,focus,yaw,stage:[s.width,s.height],buffer:[canvas.width,canvas.height],box:[Math.min(...pts.map(p=>p[0])),Math.min(...pts.map(p=>p[1])),Math.max(...pts.map(p=>p[0])),Math.max(...pts.map(p=>p[1]))],head:project(headTarget(active.bounds))};
  if(priorKey!==lastRender.recipeKey)notify();
 }
 function resetAxes(){
  if(disposed||scope.signal.aborted||graphicsLost(app.graphicsDevice)||!liveDraft||!active||candidate)return false;
  if(!(liveDraftAxis>=3?runtime.studioFace(active.handle.id,faceAxes(active.recipe.base)):runtime.studioMorph(active.handle.id,active.recipe.base.axes)))throw Error('Studio morph reset unavailable');
  liveDraft=null;liveDraftAxis=null;lastRender=null;app.renderNextFrame=true;notify();return true;
 }
 function previewAxis(index,value){
  if(!enableMorph||disposed||scope.signal.aborted||graphicsLost(app.graphicsDevice)||!active||candidate||state.pending||state.error||reactions.state().busy||!Number.isInteger(index)||index<0||index>5||!Number.isFinite(value)||value<(index>=3?FACE_RANGES[index-3][0]:-1)||value>(index>=3?FACE_RANGES[index-3][1]:1)||(liveDraftAxis!==null&&liveDraftAxis!==index))return false;
  const face=index>=3,axes=face?faceAxes(state.committed.base):state.committed.base.axes.slice();axes[face?index-3:index]=value;
  try{if(!(face?runtime.studioFace(active.handle.id,axes):runtime.studioMorph(active.handle.id,axes)))return false;liveDraft=axes;liveDraftAxis=index;lastRender=null;app.renderNextFrame=true;notify();return true}catch(e){onFault(e);return false}
 }
 const cancelHidden=()=>{if(doc.hidden)try{resetAxes()}catch(e){onFault(e)}};
 const cancelBlur=()=>{try{resetAxes()}catch(e){onFault(e)}};
 doc.addEventListener('visibilitychange',cancelHidden);doc.defaultView.addEventListener('blur',cancelBlur);
 scope.own('studio-morph-listeners',()=>{doc.removeEventListener('visibilitychange',cancelHidden);doc.defaultView.removeEventListener('blur',cancelBlur)});
 function stop(){disposed=true;app.off('update',frame);app.off('postrender',postrender)}
 const abort=()=>stop();scope.signal.addEventListener('abort',abort,{once:true});
 scope.own('studio-callbacks',()=>{stop();scope.signal.removeEventListener('abort',abort)});
 app.on('update',frame);app.on('postrender',postrender);frameCamera();
 async function retire(r){if(!r)return;await native.retire(r.handle);r.node.destroy()}
 async function applyPending(signalScope){
  const p=state.pending;if(!p)return false;
  signalScope.assertLive();
  if(graphicsLost(app.graphicsDevice))throw Error('Studio graphics device lost');
  reactions.select(null,false);
  const node=new pc.Entity('Studio candidate '+p.ticket,app);root.addChild(node);node.enabled=false;
  for(const name of ['body','head','legs'])node.addChild(new pc.Entity('Studio fallback '+name,app));
  const r={node,handle:native.create(node),recipe:p.recipe,recipeKey:studioRecipeKey(p.recipe)};candidate=r;
  app.autoRender=false;app.renderNextFrame=true;notify();
  try{
   updateRig(r,0,true);await runtime.whenIdle();signalScope.assertLive();
   if(graphicsLost(app.graphicsDevice))throw Error('Studio graphics device lost');
   if(state.pending?.ticket!==p.ticket)throw Error('Stale studio request');
   const built=native.stats().find(v=>v.id===r.handle.id);
   if(built?.status!=='ready'||built.bones!==104)throw Error(built?.error||'Native studio build failed');
   assignLayer(node);node.enabled=true;updateRig(r,0,true);
   const v=native.stats().find(v=>v.id===r.handle.id),b=modelBounds(node);
   if(!b)throw Error('Native studio bounds unavailable');
   const committed=reduce(state,{type:'verify',ticket:p.ticket,receipt:{ready:v?.status==='ready',visible:v?.visible,bones:v?.bones,fallback:v?.fallback,recipe:v?.recipe}});
   if(committed===state)throw Error('Stale studio verification');
   const old=active;active=r;r.bounds=b;state=committed;candidate=null;liveDraft=null;liveDraftAxis=null;contactBones=null;
   if(old){old.node.enabled=false;await retire(old)}
   signalScope.assertLive();
   if(graphicsLost(app.graphicsDevice))throw Error('Studio graphics device lost');
   frameCamera();contacts();app.autoRender=true;app.renderNextFrame=true;
   if(p.intent==='change'&&old?.recipe.base.sex===r.recipe.base.sex&&old.recipe.base.outfitId!==r.recipe.base.outfitId&&focus==='body')reactions.begin('outfit',reactionReady());
   notify();return true;
  }catch(e){
   if(signalScope.signal.aborted||active===r||graphicsLost(app.graphicsDevice))throw e;
   await retire(r);signalScope.assertLive();
   if(graphicsLost(app.graphicsDevice))throw e;
   candidate=null;resetAxes();state=reduce(state,{type:'fail',ticket:p.ticket,reason:String(e.message||e)});
   app.autoRender=!!active;app.renderNextFrame=true;notify();return false;
  }
 }
 return Object.freeze({initial:()=>applyPending(scope),
  previewAxis,resetAxes,
  request:(recipe,s)=>{state=reduce(state,{type:'request',recipe});if(!state.pending)resetAxes();return applyPending(s)},
  undo:s=>{if(liveDraft)return false;state=reduce(state,{type:'undo'});return applyPending(s)},retry:s=>{state=reduce(state,{type:'retry'});return applyPending(s)},
  cancel(){
   if(disposed||scope.signal.aborted||graphicsLost(app.graphicsDevice))return;
   if(liveDraft&&!candidate){resetAxes();return}
   if(candidate){state=reduce(state,{type:'cancel'});try{native.remove(candidate.handle)}catch(e){onFault(e)}notify()}
   else if(state.error&&active){state=reduce(state,{type:'cancel'});notify()}
  },
  async portrait(){
   if(disposed||scope.signal.aborted||graphicsLost(app.graphicsDevice)||!active||liveDraft||state.pending||state.error||reactions.state().busy||runtime.locomotionTrace(active.handle.id)?.mode!==A5_MOTION_CLIPS.idle||lastRender?.recipeKey!==active.recipeKey)return null;
   const captured=active,recipeKey=captured.recipeKey;
   const head=runtime.headPosition(captured.handle.id)?.position;if(!head)return null;
   const portrait=await captureCasPortraitCanvas({pc,app,subject:captured.node,head,yaw:0,document:doc});
   scope.assertLive();
   if(disposed||active!==captured||captured.recipeKey!==recipeKey||liveDraft||state.pending||state.error||reactions.state().busy||graphicsLost(app.graphicsDevice))throw Error('Stale studio portrait');
   return portrait;
  },
  wave,interrupt,
  view(next){if(liveDraft||disposed||scope.signal.aborted||graphicsLost(app.graphicsDevice))return;interrupt();if(Number.isFinite(next.yaw))yaw=next.yaw;if(['body','face'].includes(next.focus))focus=next.focus;frameCamera();notify()},
  recovery:()=>JSON.parse(JSON.stringify({recipe:state.committed??state.pending?.recipe??state.retry?.recipe??initial,history:state.history,camera:{yaw,focus}})),
  receipt,joints(){const out={};if(active)for(const c of components(active.node))for(const mi of c.meshInstances||[])for(const b of mi.skinInstance?.bones||[]){const q=b.getLocalRotation();out[b.name]=[q.x,q.y,q.z,q.w]}return out},
  trace:()=>active?runtime.locomotionTrace(active.handle.id):null
 });
}
