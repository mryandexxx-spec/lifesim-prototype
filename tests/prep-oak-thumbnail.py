"""Render the final exact oak worktop with the pinned PlayCanvas runtime.
Public QA only; no runtime patches, no source-asset mutation, no credentials."""
import base64, hashlib, http.server, json, pathlib, threading
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
ASSET=ROOT/'assets/furniture/meshy-room-v2/prep.oak.b1-81b9e607.glb'
EXPECTED='81b9e607115463899cc1e0cf3f24de98e476aec767a66a732e909f7e1ef2b0ac'
assert hashlib.sha256(ASSET.read_bytes()).hexdigest()==EXPECTED
HTML="""<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">
<style>html,body{margin:0;width:384px;height:384px;background:#eeeae2;overflow:hidden}canvas{display:block;width:384px;height:384px}</style>
<canvas id="canvas" width="384" height="384"></canvas>
<script type="module">
import * as pc from '/node_modules/playcanvas/build/playcanvas.mjs';
(async()=>{
 const canvas=document.getElementById('canvas');
 const app=new pc.Application(canvas,{graphicsDeviceOptions:{antialias:true,alpha:false,preserveDrawingBuffer:true}});
 app.setCanvasFillMode(pc.FILLMODE_NONE,384,384);app.setCanvasResolution(pc.RESOLUTION_FIXED,384,384);
 app.scene.ambientLight=new pc.Color(.52,.52,.52);
 const camera=new pc.Entity('Thumbnail camera');
 camera.addComponent('camera',{clearColor:new pc.Color(.933,.918,.886),projection:pc.PROJECTION_ORTHOGRAPHIC,orthoHeight:.86,nearClip:.01,farClip:20});
 app.root.addChild(camera);camera.setPosition(2.4,1.9,-3.3);camera.lookAt(0,.46,0);
 for(const [name,intensity,rotation] of [['Key',2.2,[45,-25,0]],['Fill',.8,[30,135,0]]]){
  const light=new pc.Entity(name);light.addComponent('light',{type:'directional',color:new pc.Color(1,1,1),intensity,castShadows:false});
  app.root.addChild(light);light.setEulerAngles(...rotation);
 }
 const asset=new pc.Asset('exact prep oak','container',{url:'/assets/furniture/meshy-room-v2/prep.oak.b1-81b9e607.glb'});
 app.assets.add(asset);await new Promise((ok,fail)=>{asset.ready(ok);asset.on('error',fail);app.assets.load(asset)});
 const model=asset.resource.instantiateRenderEntity();app.root.addChild(model);
 const meshes=model.findComponents('render').flatMap(c=>c.meshInstances);
 if(meshes.length!==1)throw Error('wrong mesh count');
 const pos=[];meshes[0].mesh.getPositions(pos);
 if(pos.length!==1289*3)throw Error('wrong mesh geometry');
 app.start();
 await new Promise(resolve=>{let frames=0;app.on('postrender',()=>{if(++frames===5)resolve()})});
 window.__thumbReady={vertices:pos.length/3,sha:'81b9e607115463899cc1e0cf3f24de98e476aec767a66a732e909f7e1ef2b0ac'};
})().catch(e=>{window.__thumbError=String(e);console.error(e)});
</script>"""
class Handler(http.server.SimpleHTTPRequestHandler):
 def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(ROOT),**kwargs)
 def do_GET(self):
  if self.path=='/prep-thumb.html':
   data=HTML.encode();self.send_response(200);self.send_header('Content-Type','text/html');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
  else:super().do_GET()
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
try:
 with sync_playwright() as p:
  browser=p.webkit.launch(timeout=30000)
  page=browser.new_page(viewport={'width':384,'height':384},device_scale_factor=1)
  page.on('pageerror',lambda e:print('THUMB_PAGE_ERROR',str(e),flush=True))
  page.goto(f'http://127.0.0.1:{server.server_port}/prep-thumb.html')
  page.wait_for_function('window.__thumbReady||window.__thumbError',timeout=60000)
  assert not page.evaluate('window.__thumbError||null'),page.evaluate('window.__thumbError')
  assert page.evaluate('window.__thumbReady.vertices')==1289
  data=page.locator('canvas').screenshot()
  browser.close()
 out=ROOT.parent/'evidence';out.mkdir(exist_ok=True)
 file=out/'prep.oak.b1-81b9e607.png';file.write_bytes(data)
 assert data[:8]==b'\x89PNG\r\n\x1a\n' and 2000<len(data)<300000
 receipt={'sha256':hashlib.sha256(data).hexdigest(),'bytes':len(data),'modelSha256':EXPECTED,'width':384,'height':384}
 (out/'thumbnail-receipt.json').write_text(json.dumps(receipt,indent=2))
 print('PREP_THUMB_RECEIPT',json.dumps(receipt),flush=True)
 # The connector can read job logs and store exact bytes as text without
 # giving a CI runner write permission. Numbered chunks prevent truncation.
 encoded=base64.b64encode(data).decode()
 for i in range(0,len(encoded),2048):
  print('PREP_THUMB_DATA',i//2048,encoded[i:i+2048],flush=True)
finally:server.shutdown()
