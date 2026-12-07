"""Render the unapproved dresser Q-D2 candidate with the pinned PlayCanvas runtime.
Public QA only; no runtime patches, no source-asset mutation, no credentials."""
import base64, hashlib, http.server, json, pathlib, threading, io
from PIL import Image,ImageChops
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
ASSET=ROOT/'assets/furniture/meshy-room-v1/dresser.reed.q-d2-5f6d0817.glb'
EXPECTED='5f6d08177ed9fb5ffc824806a9bdd65692389c77334fafcf89a859d2d4be2cd3'
assert hashlib.sha256(ASSET.read_bytes()).hexdigest()==EXPECTED
HTML="""<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">
<style>html,body{margin:0;width:300px;height:225px;background:#eeeae2;overflow:hidden}canvas{display:block;width:300px;height:225px}</style>
<canvas id="canvas" width="300" height="225"></canvas>
<script type="module">
import * as pc from '/node_modules/playcanvas/build/playcanvas.mjs';
(async()=>{
 const canvas=document.getElementById('canvas');
 const app=new pc.Application(canvas,{graphicsDeviceOptions:{antialias:true,alpha:false,preserveDrawingBuffer:true}});
 app.setCanvasFillMode(pc.FILLMODE_NONE,300,225);app.setCanvasResolution(pc.RESOLUTION_FIXED,300,225);
 app.scene.ambientLight=new pc.Color(.52,.52,.52);
 const camera=new pc.Entity('Thumbnail camera');
 camera.addComponent('camera',{clearColor:new pc.Color(.933,.918,.886),projection:pc.PROJECTION_ORTHOGRAPHIC,orthoHeight:1.04,nearClip:.01,farClip:20});
 app.root.addChild(camera);camera.setPosition(2.4,2.1,-3.3);camera.lookAt(0,.60,0);
 for(const [name,intensity,rotation] of [['Key',2.2,[45,-25,0]],['Fill',.8,[30,135,0]]]){
  const light=new pc.Entity(name);light.addComponent('light',{type:'directional',color:new pc.Color(1,1,1),intensity,castShadows:false});
  app.root.addChild(light);light.setEulerAngles(...rotation);
 }
 const asset=new pc.Asset('exact dresser Q-D2','container',{url:'/assets/furniture/meshy-room-v1/dresser.reed.q-d2-5f6d0817.glb'});
 app.assets.add(asset);await new Promise((ok,fail)=>{asset.ready(ok);asset.on('error',fail);app.assets.load(asset)});
 const model=asset.resource.instantiateRenderEntity();app.root.addChild(model);
 const meshes=model.findComponents('render').flatMap(c=>c.meshInstances);
 if(pc.version!=='2.24.1'||meshes.length!==14)throw Error('wrong engine or mesh count');
 const pos=[];for(const mi of meshes){const stream=[];mi.mesh.getPositions(stream);pos.push(...stream);}
 if(pos.length!==1668*3||pos.some(v=>!Number.isFinite(v)))throw Error('wrong mesh geometry');
 app.start();
 await new Promise(resolve=>{let frames=0;app.on('postrender',()=>{if(++frames===5)resolve()})});
 window.__thumbReady={vertices:pos.length/3,sha:'5f6d08177ed9fb5ffc824806a9bdd65692389c77334fafcf89a859d2d4be2cd3'};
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
  page=browser.new_page(viewport={'width':300,'height':225},device_scale_factor=1)
  page.on('pageerror',lambda e:print('THUMB_PAGE_ERROR',str(e),flush=True))
  page.goto(f'http://127.0.0.1:{server.server_port}/prep-thumb.html')
  page.wait_for_function('window.__thumbReady||window.__thumbError',timeout=60000)
  assert not page.evaluate('window.__thumbError||null'),page.evaluate('window.__thumbError')
  assert page.evaluate('window.__thumbReady.vertices')==1668
  assert page.evaluate("document.querySelector('canvas').width===300&&document.querySelector('canvas').height===225")
  data=page.locator('canvas').screenshot()
  with Image.open(io.BytesIO(data)) as im:
   assert im.size==(300,225) and im.format=='PNG'
   rgb=im.convert('RGB');bg=rgb.getpixel((0,0));box=ImageChops.difference(rgb,Image.new('RGB',rgb.size,bg)).point(lambda p:255 if p>8 else 0).getbbox()
   assert box and box[0]>2 and box[1]>2 and box[2]<298 and box[3]<223,('missing geometry or framing',box)
  browser.close()
 out=ROOT.parent/'evidence';out.mkdir(exist_ok=True)
 file=out/'dresser.reed.q-d2-5f6d0817.png';file.write_bytes(data)
 assert data[:8]==b'\x89PNG\r\n\x1a\n' and 2000<len(data)<300000
 receipt={'sha256':hashlib.sha256(data).hexdigest(),'bytes':len(data),'modelSha256':EXPECTED,'width':300,'height':225}
 (out/'thumbnail-receipt.json').write_text(json.dumps(receipt,indent=2))
 print('DRESSER_THUMB_RECEIPT',json.dumps(receipt),flush=True)
 # The connector can read job logs and store exact bytes as text without
 # giving a CI runner write permission. Numbered chunks prevent truncation.
 encoded=base64.b64encode(data).decode()
 for i in range(0,len(encoded),2048):
  print('DRESSER_THUMB_DATA',i//2048,encoded[i:i+2048],flush=True)
finally:server.shutdown()
