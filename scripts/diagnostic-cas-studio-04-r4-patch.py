"""Apply the R4 experiment to a temporary assembled QA site only; never to shipped sources."""
from pathlib import Path
import shutil,sys
site=Path(sys.argv[1])
root=Path(__file__).resolve().parent
def edit(path,changes):
 p=site/path;s=p.read_text()
 for old,new in changes:
  assert s.count(old)==1,(path,old,s.count(old))
  s=s.replace(old,new,1)
 p.write_text(s)
shutil.copyfile(root/'diagnostic-cas-studio-04-r4-live.mjs',site/'a5-preview/studio-morph-probe.mjs')
edit('a5-preview/world-g2-runtime-phase.mjs',[
 ("const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',q.bytes)))","const morphQA=/^__studio:/.test(row.id)&&row.motion?.studioPreview===true&&new URL(location.href).searchParams.get('cas-morph')==='qa'&&new URL(location.href).searchParams.get('cas-studio')==='qa';\n   const liveModule=morphQA?await import('./studio-morph-probe.mjs'):null;\n   const live=liveModule?await liveModule.prepare(q,base,verifiedFetch):null;\n   if(rows.get(row.id)!==row)return;\n   const renderBytes=live?.bytes??q.bytes;\n   const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',renderBytes)))"),
 ("body:{sha256:digest,bytes:q.bytes.byteLength},bodyPaths:q.bodyPaths,garmentWeights:q.garmentWeights,generated:{id:'configured-'+digest,bytes:q.bytes}","body:{sha256:digest,bytes:renderBytes.byteLength},bodyPaths:q.bodyPaths,garmentWeights:q.garmentWeights,generated:{id:live?'studio-live-'+row.id+'-'+digest:'configured-'+digest,bytes:renderBytes},liveMorph:live?{module:liveModule,rig:live.rig}:null"),
 ("await apply(a);return a;","await apply(a);if(p.liveMorph)a.liveMorph=p.liveMorph.module.attach(a,mapped,tracks,p.liveMorph.rig);return a;"),
 ("n==='body_baked'?1:n==='UMA diagnostic hat fit'","n==='body_baked'?1:a.p.liveMorph&&a.baseMeshes.includes(m)&&/^grid_/.test(n)?(bodyWeights(a.p.axes)[n]??0):n==='UMA diagnostic hat fit'"),
 ("try{\n    if(qualifiedGrid(p.sex,p.axes))candidate.seatAdapter","if(!live)try{\n    if(qualifiedGrid(p.sex,p.axes))candidate.seatAdapter"),
 ("  whenIdle(){return queue;},","  whenIdle(){return queue;},\n  studioMorph(id,axes){const row=rows.get(id),a=row?.current;if(!/^__studio:/.test(id)||!row?.motion?.studioPreview||!a?.liveMorph||!a.wrapper.enabled)return null;return a.liveMorph.set(axes);},"),
 ("...(row.current?.studioReactions?","...(row.current?.liveMorph?{liveMorph:row.current.liveMorph.state()}:{}),...(row.current?.studioReactions?")
])
edit('src/cas-studio-preview.mjs',[
 ("let state=createStudioAppearanceSession","let liveDraft=null;\n let state=createStudioAppearanceSession"),
 ("reaction:reactions.state(),reactionsAllowed:reactionReady()","reaction:reactions.state(),reactionsAllowed:reactionReady(),liveDraft"),
 ("recipeKey:active.recipeKey,frame:rendered","recipeKey:liveDraft?null:active.recipeKey,frame:rendered"),
 ("const old=active;active=r;r.bounds=b;state=committed;candidate=null;","const old=active;active=r;r.bounds=b;state=committed;candidate=null;liveDraft=null;"),
 ("await retire(r);candidate=null;state=reduce","await retire(r);candidate=null;if(liveDraft&&active){runtime.studioMorph(active.handle.id,active.recipe.base.axes);liveDraft=null;}state=reduce"),
 ("request:(recipe,s)=>{state=reduce(state,{type:'request',recipe});return applyPending(s)},","previewAxes(axes){if(disposed||scope.signal.aborted||!active||candidate||state.pending||state.error||reactions.state().busy)return false;const result=runtime.studioMorph(active.handle.id,axes);if(!result)return false;liveDraft=[...axes];lastRender=null;app.renderNextFrame=true;notify();return true;},\n  resetAxes(){if(!liveDraft||!active||candidate)return false;runtime.studioMorph(active.handle.id,active.recipe.base.axes);liveDraft=null;lastRender=null;app.renderNextFrame=true;notify();return true;},\n  request:(recipe,s)=>{state=reduce(state,{type:'request',recipe});if(!state.pending&&liveDraft&&active){runtime.studioMorph(active.handle.id,active.recipe.base.axes);liveDraft=null;app.renderNextFrame=true;notify();}return applyPending(s)},"),
 ("if(!active||state.pending||state.error||reactions.state().busy","if(!active||liveDraft||state.pending||state.error||reactions.state().busy")
])
edit('src/cas-studio-host.mjs',[
 ("request:r=>work(sc=>preview.request(r,sc)),undo:","request:r=>work(sc=>preview.request(r,sc)),previewAxes:axes=>!working&&!closing&&lease?.state().phase==='ready'&&preview?.previewAxes(axes),resetAxes:()=>preview?.resetAxes(),undo:")
])
edit('src/cas-studio-creator-ui.mjs',[
 ("stage,request,undo,retry,cancel,view,wave,interrupt,submit","stage,request,previewAxes,resetAxes,undo,retry,cancel,view,wave,interrupt,submit"),
 ("n.value=value??'';n.addEventListener","n.value=value??'';\n  if(range&&typeof previewAxes==='function'&&/^studio-field-axis[012]$/.test(id)){\n   n.addEventListener('input',()=>{if(working||closing||!receipt?.ready)return;const axes=receipt.appearance.base.axes.slice();axes[Number(id.at(-1))]=Number(n.value);previewAxes(axes)});\n   n.addEventListener('pointercancel',()=>{resetAxes();n.value=String(receipt.appearance.base.axes[Number(id.at(-1))])});\n  }\n  n.addEventListener"),
 ("n.disabled=locked||n.dataset.allowed==='false';","n.disabled=locked||n.dataset.allowed==='false'||(!!receipt?.liveDraft&&n.type!=='range');"),
 ("b.disabled=locked||!validThrough(i)","b.disabled=locked||!!receipt?.liveDraft||!validThrough(i)"),
 ("back.disabled=locked||chapter===0;","back.disabled=locked||!!receipt?.liveDraft||chapter===0;"),
 ("undoButton.disabled=locked;","undoButton.disabled=locked||!!receipt?.liveDraft;"),
 ("for(const b of cameras)b.disabled=locked;","for(const b of cameras)b.disabled=locked||!!receipt?.liveDraft;")
])
print('MORPH_R4_TEMPORARY_PATCH_COMPLETE',flush=True)
