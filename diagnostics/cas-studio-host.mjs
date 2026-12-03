import {makeDressingRoom} from './cas-studio-room.mjs';
/** Nonproduction, actual game host comparison. Imported only in assembled QA copy. */
export function mountStudioHost({pc,app,canvas,registryOpen,readGame,readRigs,readClock}){
 const mode=new URL(location.href).searchParams.get('studio-host');
 if(!['A','B'].includes(mode))return null;
 let session=null,last=null,cycle=0,worldFrames=0,studioFrames=0,worldUpdates=0,intervals=[],previousFrame=null;
 const registry=()=>document.getElementById('cas-create-dialog');
 app.on('postrender',()=>{
  if(!session){worldFrames++;return}
  if(mode==='B'){studioFrames++;const now=performance.now();if(previousFrame!==null&&intervals.length<240)intervals.push(now-previousFrame);previousFrame=now}
 });
 function frameCount(){return {worldFrames,studioFrames,worldUpdates}}
 function inspectRoots(){return app.root.children.map(n=>({name:n.name,enabled:n.enabled}))}
 function begin(){
  if(session||!registryOpen())return;
  const parent=canvas.parentNode,next=canvas.nextSibling,style=canvas.getAttribute('style');
  const originals=app.root.children.map(node=>({node,enabled:node.enabled}));
  const shell=document.createElement('dialog');shell.id='studio-host-modal';
  shell.style.cssText='position:fixed;inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;border:0;border-radius:0;padding:0;overflow:hidden;background:#d9ded0;';
  const frame=document.createElement('iframe');frame.id='studio-host-frame';frame.title='Мастерская персонажей';
  frame.style.cssText='position:absolute;inset:0;width:100%;height:100%;border:0;display:block;background:transparent;z-index:1;';
  const sex=new URL(location.href).searchParams.get('studio-sex')==='male'?'male':'female';
  const s={shell,frame,parent,next,style,originals,ambient:app.scene.ambientLight.clone(),autoRender:app.autoRender,oldRenderNext:app.renderNextFrame,initialGame:readGame(),initialRigs:readRigs(),initialClock:readClock(),frames:frameCount(),closing:false,started:performance.now()};
  session=s;intervals=[];previousFrame=null;cycle++;
  // Freeze existing root hierarchies. Game-owned update/prerender callbacks are
  // separately guarded by the diagnostic assembly, including resize.
  app.autoRender=false;app.renderNextFrame=false;
  for(const {node} of originals)node.enabled=false;
  const bridge={mode,pc,app,makeRoom:(stage,backdrop)=>makeDressingRoom(pc,app,stage,backdrop),createRuntime:()=>import('../a5-preview/world-g2-runtime-phase.mjs?mob=2e-mixamo-seat3').then(m=>m.createWorldRuntime(app)),fit(rect){
   if(mode!=='B'||session!==s)return;
   for(const [name,value] of Object.entries({position:'absolute',inset:'auto',left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px','max-width':'none','max-height':'none',margin:'0','z-index':'0','pointer-events':'none',display:'block'}))canvas.style.setProperty(name,value,'important');
  },finish(receipt){
   if(session!==s||s.closing)return;
   s.closing=true;
   // Let the child finish its own disposal promise before removing the iframe.
   requestAnimationFrame(()=>restore(s,receipt));
  }};
  window.__CASStudioHostBridge=bridge;
  if(mode==='B'){shell.append(canvas);bridge.fit({left:0,top:0,width:1,height:1})}
  shell.append(frame);document.body.append(shell);
  shell.addEventListener('cancel',e=>{e.preventDefault();const w=frame.contentWindow;if(w?.studioEvidence)void w.studioEvidence.dispose();});
  shell.showModal();frame.src='./cas-studio-r1.html?studio-hosted=1&sex='+sex;
 }
 function restore(s,receipt){
  if(session!==s)return;
  // Do not erase unexplained additional nodes to make a cleanup test pass.
  const unexpected=app.root.children.filter(n=>!s.originals.some(o=>o.node===n));
  for(const {node,enabled} of s.originals)node.enabled=enabled;
  app.scene.ambientLight=s.ambient;
  if(mode==='B'){
   if(s.next?.parentNode===s.parent)s.parent.insertBefore(canvas,s.next);else s.parent.append(canvas);
   if(s.style===null)canvas.removeAttribute('style');else canvas.setAttribute('style',s.style);
   app.updateCanvasSize();
  }
  const exactRoots=app.root.children.length===s.originals.length&&s.originals.every((o,i)=>app.root.children[i]===o.node&&o.node.enabled===o.enabled);
  const sameCanvas=canvas.parentNode===s.parent&&canvas.nextSibling===s.next&&canvas.getAttribute('style')===s.style;
  last={mode,cycle,receipt,sameGame:readGame()===s.initialGame,initialClock:s.initialClock,exitClock:readClock(),initialRigs:s.initialRigs,exitRigs:readRigs(),exactRoots,unexpected:unexpected.map(n=>n.name),sameCanvas,framesBefore:s.frames,framesAtExit:frameCount(),intervals:intervals.slice(),elapsedMs:Math.round(performance.now()-s.started),registryOpen:registryOpen()};
  s.shell.close();s.shell.remove();delete window.__CASStudioHostBridge;
  session=null;app.autoRender=s.autoRender;app.renderNextFrame=true;
  document.getElementById('cas-new')?.focus({preventScroll:true});
  console.log('STUDIO_HOST_EXIT',JSON.stringify(last));
 }
 document.addEventListener('click',e=>{
  if(e.target?.closest?.('#cas-new')&&registryOpen()){
   e.preventDefault();e.stopImmediatePropagation();begin();
  }
 },true);
 const api={active:()=>!!session,worldUpdate:()=>worldUpdates++,state:()=>({mode,cycle,active:!!session,last,counts:frameCount(),entryCounts:session?.frames??null,clock:readClock(),rigs:readRigs(),roots:inspectRoots(),sameGame:session?readGame()===session.initialGame:null,registryOpen:registryOpen(),appAutoRender:app.autoRender,canvas:{parent:canvas.parentNode?.id||canvas.parentNode?.tagName,width:canvas.width,height:canvas.height},sameDevice:session?mode==='B':null})};
 window.__CASStudioHost=api;
 return api;
}
