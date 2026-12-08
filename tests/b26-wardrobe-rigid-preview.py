"""Actual rigid cabinet binding/render proof; no characters or gameplay claim."""
import hashlib,http.server,json,pathlib,threading,io,base64
from PIL import Image,ImageChops
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
profile=json.loads((ROOT/'tests/b26-wardrobe-control-profile.json').read_text())
asset=ROOT/'assets/qa/b26-q-w2'/profile['assetFile']
assert len(asset.read_bytes())==profile['bytes'] and hashlib.sha256(asset.read_bytes()).hexdigest()==profile['sha256']
CONSUMERS=['src/meshy-furniture-visual.js','src/storage-contact.mjs','src/storage-reach-preview.mjs','src/storage-hand-calibration.mjs','src/storage-hand-calibrations.mjs','src/game.js']
EXPECTED=['21d6d70557a34182862c3c03e7234641ea196a1c', '18d334413d7166c32150e03456d873404cc5034b', '37afbf71a333501b3da2d9bdac632a0bc56f0903', '425290b3aab435f6880cf5bdd5dd39ca7081a496', 'd19692fc5b29b9323aadb3e3feb70d2914a034ad', 'aad3585a99ebc977b1642c886fc8956e3b2ac6cd']
def blob(b):return hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()
assert [blob((ROOT/n).read_bytes()) for n in CONSUMERS]==EXPECTED
HTML='''<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">
<style>html,body{margin:0;width:450px;height:550px;background:#eeeae2;overflow:hidden}canvas{display:block;width:450px;height:550px}</style>
<canvas id="canvas" width="450" height="550"></canvas>
<script type="importmap">{"imports":{"playcanvas":"/node_modules/playcanvas/build/playcanvas.mjs"}}</script>
<script type="module">
import * as pc from 'playcanvas';
import {bindNativeFurnitureParts,applyNativeFurnitureParts} from '/src/meshy-furniture-visual.js';
import {storageInspectionState,storageHandleFrame} from '/src/storage-contact.mjs';
(async()=>{
 const require=(v,m)=>{if(!v)throw Error(m)};
 const spec=await (await fetch('/tests/b26-wardrobe-control-profile.json')).json();
 const bytes=await (await fetch('/assets/qa/b26-q-w2/'+spec.assetFile)).arrayBuffer();
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
 require(digest===spec.sha256&&bytes.byteLength===spec.bytes,'exact input identity');
 const canvas=document.getElementById('canvas'),app=new pc.Application(canvas,{graphicsDeviceOptions:{antialias:false,alpha:false,preserveDrawingBuffer:true}});
 require(pc.version==='2.24.1','pinned engine');
 app.setCanvasFillMode(pc.FILLMODE_NONE,450,550);app.setCanvasResolution(pc.RESOLUTION_FIXED,450,550);app.scene.ambientLight=new pc.Color(.52,.52,.52);
 const camera=new pc.Entity('Exact cabinet preview camera');camera.addComponent('camera',{clearColor:new pc.Color(.933,.918,.886),projection:pc.PROJECTION_ORTHOGRAPHIC,orthoHeight:1.55,nearClip:.01,farClip:20});app.root.addChild(camera);camera.setPosition(3,2.5,-4);camera.lookAt(0,1.12,0);
 for(const [name,intensity,rotation] of [['Key',2.2,[45,-25,0]],['Fill',.8,[30,135,0]]]){const light=new pc.Entity(name);light.addComponent('light',{type:'directional',color:new pc.Color(1,1,1),intensity,castShadows:false});app.root.addChild(light);light.setEulerAngles(...rotation);}
 const asset=new pc.Asset('exact Q-W2 cabinet','container',{url:'/assets/qa/b26-q-w2/'+spec.assetFile});app.assets.add(asset);await new Promise((ok,fail)=>{asset.ready(ok);asset.on('error',fail);app.assets.load(asset)});
 const model=asset.resource.instantiateRenderEntity();app.root.addChild(model);
 const meshList=()=>model.findComponents('render').flatMap(c=>c.meshInstances),original=meshList();require(original.length===6,'actual primitive count');
 let triangles=0,vertices=0;for(const mi of original){const p=[];mi.mesh.getPositions(p);require(p.every(Number.isFinite),'finite loaded stream');vertices+=p.length/3;triangles+=mi.mesh.primitive[0].count/3;}
 require(vertices===852&&triangles===284,'actual geometry count');
 const fit={scale:{x:1,y:1,z:1},offset:{x:0,y:0,z:0},rotationX:0,rotationY:0};
 const bound=bindNativeFurnitureParts(model,spec,fit);require(bound.length===2,'two actual door nodes');
 const xyz=v=>[v.x,v.y,v.z],carcass=model.findByName('carcass'),fixed=xyz(carcass.getPosition());
 const observations=[];
 function inspect(amount){
  applyNativeFurnitureParts(bound,amount);const current=meshList();require(current.length===original.length&&current.every((mi,i)=>mi===original[i]&&mi.visible!==false),'stable visible mesh identity');
  require(xyz(carcass.getPosition()).every((v,k)=>Math.abs(v-fixed[k])<1e-7),'stationary carcass');
  const handles=[];
  for(let i=0;i<bound.length;i++){
   const b=bound[i],angle=(i===0?35:-35)*amount*Math.PI/180,s=Math.sin(angle),c=Math.cos(angle),h=b.handles[0],m=b.part.getWorldTransform();
   const observed=storageHandleFrame(h,p=>xyz(m.transformPoint(new pc.Vec3(...p))),p=>xyz(m.transformVector(new pc.Vec3(...p))));
   const expected=[b.rest[0]+c*h.point[0]+s*h.point[2],h.point[1],b.rest[2]-s*h.point[0]+c*h.point[2]],expectedAxis=[c,0,-s],expectedOutward=[-s,0,-c];
   const delta=(a,b)=>Math.hypot(...a.map((v,k)=>v-b[k]));
   require(delta(observed.point,expected)<2e-6&&delta(observed.axis,expectedAxis)<2e-6&&delta(observed.outward,expectedOutward)<2e-6,'actual native hinge surface differs from independent analytic frame');
   require(Math.abs(b.part.getLocalEulerAngles().y-(i===0?35:-35)*amount)<.001,'actual door angle');handles.push(observed);
  }
  return {amount,handles,parts:bound.map(b=>({name:b.part.name,position:xyz(b.part.getLocalPosition()),rotation:xyz(b.part.getLocalEulerAngles())})),meshes:current.length};
 }
 for(let i=0;i<=32;i++)observations.push(inspect(i/32));for(let i=31;i>=0;i--)observations.push(inspect(i/32));
 const quarter=storageInspectionState({id:'wardrobe',phase:'using',targetInstanceId:'actual-control',elapsed:22*.22},'actual-control',spec.articulation);
 require(quarter.phase==='opening'&&quarter.amount>0&&quarter.amount<1,'existing native wardrobe clock');
 require(storageInspectionState({id:'wardrobe',phase:'walking',targetInstanceId:'actual-control',elapsed:0},'actual-control',spec.articulation).amount===0,'no walking articulation');
 const negative=[];
 for(const [name,mutate] of [['capability',p=>p.articulation.capability='storage.inspect'],['motion',p=>p.articulation.parts[0].rotation=[0,111,0]]]){const p=JSON.parse(JSON.stringify(spec));mutate(p);let rejected=false;try{bindNativeFurnitureParts(model,p,fit)}catch(e){rejected=true}require(rejected,'invalid '+name+' accepted');negative.push(name);}
 const renamed=bound[1].part,oldName=renamed.name;renamed.name='missing-control-door';let rejected=false;try{bindNativeFurnitureParts(model,spec,fit)}catch(e){rejected=true}renamed.name=oldName;require(rejected,'missing real part accepted');negative.push('actual-missing-door');
 app.start();await new Promise(resolve=>{let frames=0;app.on('postrender',()=>{if(++frames===5)resolve()})});
 window.__qw={status:'ACTUAL_RIGID_BINDING_PASS',sha256:digest,bytes:bytes.byteLength,engine:pc.version,previewGraphics:{antialiasRequested:false,preserveDrawingBuffer:true,samples:app.graphicsDevice.samples,context:app.graphicsDevice.gl.getContextAttributes(),scope:'isolated rigid screenshot fixture; native game graphics unchanged'},vertices,triangles,observations,negative,clock:quarter,scope:'actual GLB/native rigid articulation and measured surface only; no human interaction or full reuse claim'};
 window.__qwView=async(amount,front=false)=>{inspect(amount);if(front)camera.setPosition(0,1.6,-4);else camera.setPosition(3,2.5,-4);camera.lookAt(0,1.12,0);await new Promise(r=>{let frames=0;const done=()=>{if(++frames===3){app.off('frameend',done);r();}};app.on('frameend',done)});return {...inspect(amount),renderMeshWorld:original.map(mi=>({name:mi.node.name,matrix:Array.from(mi.node.getWorldTransform().data)})),cameraWorld:Array.from(camera.getWorldTransform().data),drawCalls:app.stats.drawCalls.total}};
 window.__qwPixels=()=>{
  const gl=app.graphicsDevice.gl;require(gl&&!gl.isContextLost(),'live actual WebGL context required');
  const width=gl.drawingBufferWidth,height=gl.drawingBufferHeight,data=new Uint8Array(width*height*4),priorError=gl.getError();
  const target=gl.READ_FRAMEBUFFER??gl.FRAMEBUFFER,binding=gl.READ_FRAMEBUFFER_BINDING??gl.FRAMEBUFFER_BINDING,priorRead=gl.getParameter(binding);
  gl.bindFramebuffer(target,null);const bindError=gl.getError();gl.finish();gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,data);const readError=gl.getError();gl.bindFramebuffer(target,priorRead);const restoreError=gl.getError();
  let text='';for(let i=0;i<data.length;i+=4096)text+=String.fromCharCode(...data.subarray(i,i+4096));
  const uniform=name=>{const s=app.graphicsDevice.scope.resolve(name),v=s.getValue?.()??s.value;return v?Array.from(v.data??v):null;};
  return {width,height,rgbaB64:btoa(text),errors:{priorError,bindError,readError,restoreError},readSource:'default canvas framebuffer; original READ binding restored',originalReadWasDefault:priorRead===null,appFrame:app.frame,autoRender:app.autoRender,modelUniform:uniform('matrix_model'),viewProjectionUniform:uniform('matrix_viewProjection')};
 };
})().catch(e=>{window.__qwError=String(e.stack||e);console.error(e)});
</script>'''
class Handler(http.server.SimpleHTTPRequestHandler):
 def __init__(self,*args,**kw):super().__init__(*args,directory=str(ROOT),**kw)
 def do_GET(self):
  if self.path=='/q-w1-preview.html':
   data=HTML.encode();self.send_response(200);self.send_header('Content-Type','text/html');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
  else:super().do_GET()
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
out=pathlib.Path('evidence');out.mkdir(exist_ok=True)
try:
 with sync_playwright() as pw:
  browser=pw.webkit.launch(timeout=30000);page=browser.new_page(viewport={'width':450,'height':550},device_scale_factor=1)
  page.goto(f'http://127.0.0.1:{server.server_port}/q-w1-preview.html');page.wait_for_function('window.__qw||window.__qwError',timeout=60000)
  assert not page.evaluate('window.__qwError||null'),page.evaluate('window.__qwError')
  result=page.evaluate('window.__qw');result['consumerBlobs']={n:h for n,h in zip(CONSUMERS,EXPECTED)}
  result['renderedViews']=[]
  for label,amount,front in [('closed',0,False),('open',1,False),('open-front',1,True),('reclosed',0,False)]:
   actual=page.evaluate('async a=>__qwView(a.amount,a.front)',{'amount':amount,'front':front});page.wait_for_timeout(120)
   compositor=page.locator('canvas').screenshot()
   canvas_png=base64.b64decode(page.evaluate("()=>document.querySelector('canvas').toDataURL('image/png').split(',')[1]"))
   native=page.evaluate('()=>__qwPixels()');raw=base64.b64decode(native.pop('rgbaB64'));assert (native['width'],native['height'])==(450,550)
   native['sha256']=hashlib.sha256(raw).hexdigest();(out/('q-w1-'+label+'.rgba')).write_bytes(raw)
   (out/('q-w1-'+label+'-native-read.json')).write_text(json.dumps(native,indent=2));print('Q_W1_NATIVE_READ',label,json.dumps(native),flush=True)
   im=Image.frombytes('RGBA',(450,550),raw).transpose(Image.Transpose.FLIP_TOP_BOTTOM);buf=io.BytesIO();im.save(buf,format='PNG');data=buf.getvalue()
   with Image.open(io.BytesIO(data)) as im:
    assert im.size==(450,550);rgb=im.convert('RGB');bg=rgb.getpixel((0,0));box=ImageChops.difference(rgb,Image.new('RGB',rgb.size,bg)).point(lambda p:255 if p>8 else 0).getbbox();assert box and box[0]>2 and box[1]>2 and box[2]<448 and box[3]<548,box
   (out/('q-w1-'+label+'.png')).write_bytes(data);(out/('q-w1-'+label+'-compositor.png')).write_bytes(compositor);(out/('q-w1-'+label+'-canvas.png')).write_bytes(canvas_png)
   result['renderedViews'].append({'view':label,'sha256':hashlib.sha256(data).hexdigest(),'bytes':len(data),'actual':actual,'pixelSource':'actual WebGL framebuffer RGBA, normal top-down PNG encoding','nativeRead':native,'canvasSha256':hashlib.sha256(canvas_png).hexdigest(),'compositorSha256':hashlib.sha256(compositor).hexdigest()})
  browser.close()
 (out/'rigid-preview-result.json').write_text(json.dumps(result,indent=2))
 assert result['renderedViews'][0]['sha256']==result['renderedViews'][-1]['sha256'],'reclosed image differs from the original closed model'
 assert result['renderedViews'][0]['sha256']!=result['renderedViews'][1]['sha256'],'open view reused stale closed canvas'
 assert result['renderedViews'][1]['sha256']!=result['renderedViews'][2]['sha256'],'front view reused stale camera canvas'
 assert result['renderedViews'][0]['actual']['renderMeshWorld']!=result['renderedViews'][1]['actual']['renderMeshWorld'],'render mesh matrices did not follow actual moving doors'
 assert result['renderedViews'][1]['actual']['cameraWorld']!=result['renderedViews'][2]['actual']['cameraWorld'],'actual camera matrix did not move'
 assert all(v==0 for view in result['renderedViews'] for v in view['nativeRead']['errors'].values()),'native GL errors retained; no visual qualification'
 print('Q_W1_RIGID_NATIVE_PASS',json.dumps({k:v for k,v in result.items() if k not in ('observations','renderedViews')}),flush=True)
finally:server.shutdown()
