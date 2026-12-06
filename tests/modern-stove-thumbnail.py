"""Render the exact B2.2 stove fit with the pinned native PlayCanvas renderer.
Read-only asset authoring evidence; no image editing or simulation hooks.
"""
import hashlib, http.server, json, pathlib, threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
ASSET = ROOT / 'assets/furniture/meshy-room-v2/kitchen_stove.glb'
EXPECTED = 'c50e1b125b3a6c44bc1b4466ba8194324ce401e1ec7fc007960a65314973477c'
assert len(ASSET.read_bytes()) == 299512
assert hashlib.sha256(ASSET.read_bytes()).hexdigest() == EXPECTED
HTML = r'''<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">
<style>html,body{margin:0;width:384px;height:384px;background:transparent;overflow:hidden}canvas{display:block;width:384px;height:384px}</style>
<canvas id="canvas" width="384" height="384"></canvas>
<script type="module">
import * as pc from '/vendor/playcanvas.mjs';
import {meshyFurnitureFit,meshyFurnitureUrl,meshyFurnitureSpec} from '/src/meshy-furniture-policy.js';
(async()=>{
 const sku='stove.modern',fit=meshyFurnitureFit(sku),spec=meshyFurnitureSpec(sku);
 if(spec.sha256!=='c50e1b125b3a6c44bc1b4466ba8194324ce401e1ec7fc007960a65314973477c'||fit.footprint.height!==.9873)
  throw Error('Wrong exact modern stove fit');
 const canvas=document.getElementById('canvas');
 const app=new pc.Application(canvas,{graphicsDeviceOptions:{antialias:true,alpha:true,preserveDrawingBuffer:true}});
 app.setCanvasFillMode(pc.FILLMODE_NONE,384,384);app.setCanvasResolution(pc.RESOLUTION_FIXED,384,384);
 app.scene.ambientLight=new pc.Color(.52,.52,.52);
 const camera=new pc.Entity('Thumbnail camera');
 camera.addComponent('camera',{clearColor:new pc.Color(0,0,0,0),projection:pc.PROJECTION_ORTHOGRAPHIC,orthoHeight:.88,nearClip:.01,farClip:20});
 app.root.addChild(camera);camera.setPosition(2.4,1.9,-3.3);camera.lookAt(0,.46,0);
 for(const [name,intensity,rotation] of [['Key',2.2,[45,-25,0]],['Fill',.8,[30,135,0]]]){
  const light=new pc.Entity(name);light.addComponent('light',{type:'directional',color:new pc.Color(1,1,1),intensity,castShadows:false});
  app.root.addChild(light);light.setEulerAngles(...rotation);
 }
 const asset=new pc.Asset('exact modern stove','container',{url:'/'+meshyFurnitureUrl(sku).replace(/^\.\//,'')});
 app.assets.add(asset);await new Promise((ok,fail)=>{asset.ready(ok);asset.on('error',fail);app.assets.load(asset)});
 const pivot=new pc.Entity('exact furniture fit'),model=asset.resource.instantiateRenderEntity();
 pivot.setLocalPosition(fit.offset.x,fit.offset.y,fit.offset.z);
 pivot.setLocalEulerAngles(fit.rotationX,fit.rotationY,0);
 model.setLocalScale(fit.scale.x,fit.scale.y,fit.scale.z);pivot.addChild(model);app.root.addChild(pivot);
 const meshes=model.findComponents('render').flatMap(c=>c.meshInstances);
 if(meshes.length!==1||!model.findByName('geometry_0'))throw Error('Wrong source node/mesh');
 const positions=[],indices=[];meshes[0].mesh.getPositions(positions);meshes[0].mesh.getIndices(indices);
 if(positions.length!==2717*3||indices.length!==2746*3)throw Error('Wrong actual source geometry');
 const points=[];for(let i=0;i<positions.length;i+=3)points.push(meshes[0].node.getWorldTransform().transformPoint(new pc.Vec3(...positions.slice(i,i+3))).toArray());
 const bounds={min:[0,1,2].map(k=>Math.min(...points.map(p=>p[k]))),max:[0,1,2].map(k=>Math.max(...points.map(p=>p[k])))};
 const expected=[[-.5487,0,-.4092],[.5487,.9873,.4092]];
 if([bounds.min,bounds.max].some((p,i)=>p.some((v,k)=>!Number.isFinite(v)||Math.abs(v-expected[i][k])>2e-6)))throw Error('Rendered fit bounds mismatch');
 app.start();await new Promise(resolve=>{let frames=0;app.on('postrender',()=>{if(++frames===6)resolve()})});
 window.__thumbReady={sku,vertices:2717,triangles:2746,modelSha256:spec.sha256,fit,bounds,engine:pc.version};
})().catch(e=>{window.__thumbError=String(e);console.error(e)});
</script>'''

class Handler(http.server.SimpleHTTPRequestHandler):
 def __init__(self,*args,**kwargs):
  super().__init__(*args,directory=str(ROOT),**kwargs)
 def do_GET(self):
  if self.path=='/modern-stove-thumb.html':
   data=HTML.encode();self.send_response(200);self.send_header('Content-Type','text/html');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
  else:
   super().do_GET()

server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
try:
 with sync_playwright() as p:
  browser=p.webkit.launch(timeout=30000)
  page=browser.new_page(viewport={'width':384,'height':384},device_scale_factor=1)
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(f'http://127.0.0.1:{server.server_port}/modern-stove-thumb.html')
  page.wait_for_function('window.__thumbReady||window.__thumbError',timeout=60000)
  assert not page.evaluate('window.__thumbError||null'),page.evaluate('window.__thumbError')
  receipt=page.evaluate('window.__thumbReady')
  assert receipt['engine']=='2.24.1' and not errors,(receipt,errors)
  data=page.locator('canvas').screenshot(omit_background=True)
  browser.close()
 out=ROOT.parent/'evidence';out.mkdir(exist_ok=True)
 assert data[:8]==b'\x89PNG\r\n\x1a\n' and 2000<len(data)<300000
 (out/'stove.modern.b2-a1.png').write_bytes(data)
 receipt.update({'sha256':hashlib.sha256(data).hexdigest(),'bytes':len(data),'width':384,'height':384,'pageErrors':errors})
 (out/'modern-stove-thumbnail.json').write_text(json.dumps(receipt,indent=2))
 print('MODERN_STOVE_THUMBNAIL',json.dumps(receipt),flush=True)
finally:
 server.shutdown()
