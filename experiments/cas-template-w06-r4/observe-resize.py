#!/usr/bin/env python3
"""Disposable R4.1 hypothesis probe, never used by main/Pages.
Preserve native close reasons and test every original assertion. A transient
viewport mismatch may defer the Studio camera for at most 750ms after an
actual viewport change. Persistent out-of-canvas bounds still fail closed.
No geometry, weights, body, slot, saved state or motion modification.
"""
import hashlib,json,pathlib,sys
site=pathlib.Path(sys.argv[1]).resolve();out=pathlib.Path(sys.argv[2]).resolve()
def git_blob(b):
    return hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()
def receipt(b):
    return {'bytes':len(b),'sha256':hashlib.sha256(b).hexdigest(),'gitBlob':git_blob(b)}
def change(s,a,b):
    if s.count(a)!=1: raise ValueError('W06 R4.1 exact source anchor '+a)
    return s.replace(a,b,1)
p=site/'src/cas-studio-host.mjs'
before=p.read_bytes()
assert git_blob(before)=='6c9deee219a042736bae9911056881ba745ab6cf'
s=before.decode()
s=change(s,"   if(!lease||terminalCleanup)return;\n   if(!closing&&!committed&&creation&&reason==='context-lost'){","   if(!lease||terminalCleanup)return;\n   console.warn('W06_R4_STUDIO_SHUTDOWN',JSON.stringify({reason,cycle,committed,closing,deviceLost:graphicsLost(app.graphicsDevice),viewport:[doc.defaultView.innerWidth,doc.defaultView.innerHeight]}));\n   if(!closing&&!committed&&creation&&reason==='context-lost'){")
s=change(s,"onFault:()=>void shutdown('frame-fault')","onFault:e=>{console.warn('W06_R4_STUDIO_FRAME_FAULT',String(e?.stack||e));void shutdown('frame-fault')}")
s=change(s,"catch(e){if(!closing)void shutdown('preview-fault')}","catch(e){console.warn('W06_R4_STUDIO_PREVIEW_FAULT',String(e?.stack||e));if(!closing)void shutdown('preview-fault')}")
p.write_text(s)
q=site/'src/cas-studio-preview.mjs';orig=q.read_bytes()
assert git_blob(orig)=='35f265fe07b0c425ca2702e88abce49a1a57a305'
s=orig.decode()
s=change(s," const doc=stage.ownerDocument,canvas=app.graphicsDevice.canvas,composition=app.scene.layers;",""" const doc=stage.ownerDocument,canvas=app.graphicsDevice.canvas,composition=app.scene.layers;
 // Diagnostic candidate: one bounded settling window on actual viewport change.
 const viewportStamp=()=>[doc.defaultView.innerWidth,doc.defaultView.innerHeight].join(':');
 let viewport=viewportStamp(),resizeUntil=-1,deferredLayout=null;
 function noteViewport(){
  const next=viewportStamp();
  if(next!==viewport){viewport=next;resizeUntil=performance.now()+750;console.warn('W06_R4_STUDIO_VIEWPORT',JSON.stringify({viewport}));}
 }
 const rectKey=(s,c)=>[s.left,s.top,s.width,s.height,c.left,c.top,c.width,c.height].join(':');""")
s=change(s,"  const s=stage.getBoundingClientRect(),c=canvas.getBoundingClientRect();\n  if(!s.width||!s.height||!c.width||!c.height)return;","""  noteViewport();
  const s=stage.getBoundingClientRect(),c=canvas.getBoundingClientRect();
  if(!s.width||!s.height||!c.width||!c.height){
   if(deferredLayout&&performance.now()>resizeUntil)throw Error('Studio stage has no area after viewport settling');
   return;
  }""")
s=change(s,"  if(x<-.002||y<-.002||x+w>1.002||y+h>1.002)throw Error('Studio stage outside game canvas');","""  if(x<-.002||y<-.002||x+w>1.002||y+h>1.002){
   const evidence={viewport,stage:s.toJSON(),canvas:c.toJSON(),normalized:[x,y,w,h]};
   if(performance.now()<=resizeUntil){
    if(!deferredLayout){
     deferredLayout={enabled:camera.camera.enabled,at:performance.now()};
     camera.camera.enabled=false;lastRender=null;
     console.warn('W06_R4_STUDIO_DEFER_RECT',JSON.stringify(evidence));
    }
    return;
   }
   console.warn('W06_R4_STUDIO_INVALID_RECT',JSON.stringify(evidence));
   throw Error('Studio stage outside game canvas');
  }
  if(deferredLayout){
   const d=deferredLayout;deferredLayout=null;camera.camera.enabled=d.enabled;
   console.warn('W06_R4_STUDIO_RECT_SETTLED',JSON.stringify({viewport,elapsedMs:performance.now()-d.at,normalized:[x,y,w,h]}));
  }""")
s=change(s,"viewKey=[s.left,s.top,s.width,s.height,c.width,c.height].join(':');","viewKey=rectKey(s,c);")
s=change(s," function resize(){const s=stage.getBoundingClientRect(),c=canvas.getBoundingClientRect();const key=[s.left,s.top,s.width,s.height,c.width,c.height].join(':');if(key!==viewKey)frameCamera()}"," function resize(){noteViewport();const s=stage.getBoundingClientRect(),c=canvas.getBoundingClientRect();const key=rectKey(s,c);if(deferredLayout||key!==viewKey)frameCamera()}")
s=change(s,"if(disposed||scope.signal.aborted||graphicsLost(app.graphicsDevice))return;rendered++;if(!active)return;","if(disposed||scope.signal.aborted||graphicsLost(app.graphicsDevice)||deferredLayout)return;rendered++;if(!active)return;")
q.write_text(s)
out.mkdir(parents=True,exist_ok=True)
report={'scope':'disposable diagnostic resize hypothesis only','hostBefore':receipt(before),'hostAfter':receipt(p.read_bytes()),'previewBefore':receipt(orig),'previewAfter':receipt(q.read_bytes()),'maxViewportSettlingMs':750}
(out/'w06-r4-1-resize-overlay.json').write_text(json.dumps(report,indent=2))
print('W06_R4_1_RESIZE_OVERLAY',json.dumps(report),flush=True)
