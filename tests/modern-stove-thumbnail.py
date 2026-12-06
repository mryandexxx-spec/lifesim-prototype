"""Render the exact proportional stove through the actual furniture policy.

This is bounded asset-authoring evidence. The screenshots are direct renders,
not image edits, and do not qualify the complete gameplay interaction.
"""
import base64
import struct
import zlib
import hashlib
import http.server
import json
import pathlib
import threading
from playwright.sync_api import sync_playwright

def png_rgba(data):
 """Decode the browser's unedited 8-bit RGBA PNG for pixel comparisons only."""
 assert data[:8] == b'\x89PNG\r\n\x1a\n'
 pos, packed, header = 8, bytearray(), None
 while pos < len(data):
  length = struct.unpack_from('>I', data, pos)[0]
  kind, payload = data[pos+4:pos+8], data[pos+8:pos+8+length]
  assert len(payload) == length and pos + 12 + length <= len(data)
  assert (zlib.crc32(kind + payload) & 0xffffffff) == struct.unpack_from('>I', data, pos+8+length)[0]
  if kind == b'IHDR':
   header = struct.unpack('>IIBBBBB', payload)
  elif kind == b'IDAT':
   packed.extend(payload)
  pos += length + 12
  if kind == b'IEND':
   break
 assert pos == len(data) and header == (384, 384, 8, 6, 0, 0, 0), header
 width, height = header[:2]
 raw, stride = zlib.decompress(packed), width * 4
 assert len(raw) == height * (stride + 1)
 previous, pixels = bytearray(stride), bytearray()
 for y in range(height):
  offset = y * (stride + 1)
  mode, row = raw[offset], bytearray(raw[offset+1:offset+1+stride])
  assert mode in range(5), mode
  for i in range(stride):
   left, up, corner = row[i-4] if i >= 4 else 0, previous[i], previous[i-4] if i >= 4 else 0
   if mode == 1:
    predictor = left
   elif mode == 2:
    predictor = up
   elif mode == 3:
    predictor = (left + up) // 2
   elif mode == 4:
    p = left + up - corner
    distances = [abs(p-left), abs(p-up), abs(p-corner)]
    predictor = [left, up, corner][distances.index(min(distances))]
   else:
    predictor = 0
   row[i] = (row[i] + predictor) & 255
  pixels.extend(row)
  previous = row
 return bytes(pixels)


def visible_pixels(rgba):
 """Ignore invisible RGB noise by comparing premultiplied RGBA values."""
 pixels = bytearray(len(rgba))
 for i in range(0, len(rgba), 4):
  alpha = rgba[i+3]
  pixels[i:i+4] = bytes([rgba[i]*alpha//255, rgba[i+1]*alpha//255,
                         rgba[i+2]*alpha//255, alpha])
 return bytes(pixels)


def compare_capture_views(images, pixel_buffers):
 comparisons, failures = [], []
 if len({item['sha256'] for item in images}) != 3:
  failures.append('The three actual camera PNGs must have distinct hashes')
 if len({item['pixelSha256'] for item in images}) != 3:
  failures.append('The three camera captures contain duplicate decoded pixels')
 for first in range(len(images)):
  for second in range(first+1, len(images)):
   a, b = pixel_buffers[first], pixel_buffers[second]
   assert len(a) == len(b) == 384*384*4
   changed, absolute = 0, 0
   for i in range(0, len(a), 4):
    delta = [abs(a[i+k]-b[i+k]) for k in range(4)]
    changed += max(delta) >= 8
    absolute += sum(delta)
   fraction, mean_delta = changed/(384*384), absolute/len(a)
   matrix_delta = max(abs(x-y) for x,y in zip(images[first]['camera']['viewMatrix'], images[second]['camera']['viewMatrix']))
   passed = fraction >= .02 and mean_delta >= 1 and matrix_delta > .05
   comparisons.append({'first': images[first]['camera']['name'], 'second': images[second]['camera']['name'],
    'changedPixels': changed, 'changedFraction': fraction, 'meanPremultipliedRgbaDelta': mean_delta,
    'maximumViewMatrixDelta': matrix_delta, 'pass': passed})
   if not passed:
    failures.append('Camera views are not meaningfully distinct: '+images[first]['camera']['name']+' / '+images[second]['camera']['name'])
 return comparisons, failures

ROOT = pathlib.Path(__file__).resolve().parents[1]
manifest = {
 'assetFile': 'stove.modern.b2-proportions-f6ce72bd.glb',
 'sha256': 'f6ce72bdcca97c7187b073ec49c38b22f2ae1c4965968adb90315ea18d858b59',
 'bytes': 302048,
 'sourceSha256': 'c50e1b125b3a6c44bc1b4466ba8194324ce401e1ec7fc007960a65314973477c',
}
asset_path = ROOT / 'assets/furniture/meshy-room-v2' / manifest['assetFile']
asset_bytes = asset_path.read_bytes()
assert len(asset_bytes) == manifest['bytes']
assert hashlib.sha256(asset_bytes).hexdigest() == manifest['sha256']
ASSET_URL = '/' + asset_path.relative_to(ROOT).as_posix()
THUMBNAIL = ROOT / 'assets/furniture/meshy-room-v2/thumbnails/stove.modern.b2-proportions-23838b5e.png'
THUMBNAIL_SHA256 = '23838b5ebd78a3bf8912542dae624b4582ad99137e9a7635103c4dd85b03a799'
thumbnail_bytes = THUMBNAIL.read_bytes()
assert len(thumbnail_bytes) == 85937 and hashlib.sha256(thumbnail_bytes).hexdigest() == THUMBNAIL_SHA256
png_rgba(thumbnail_bytes)
EXPECTED = {'min': [-.2264800422, 0, -.4381920462], 'max': [.4264800422, .9871914098, .4381920462]}
HTML = r'''<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">
<style>html,body{margin:0;width:384px;height:384px;background:transparent;overflow:hidden}canvas{display:block;width:384px;height:384px}</style>
<canvas id="canvas" width="384" height="384"></canvas>
<script type="module">
import * as pc from '/vendor/playcanvas.mjs';
import {meshyFurnitureFit,meshyFurnitureUrl,meshyFurnitureSpec,meshyFurnitureThumbnailUrl} from '/src/meshy-furniture-policy.js';
(async()=>{
 const sku='stove.modern',fit=meshyFurnitureFit(sku),spec=meshyFurnitureSpec(sku);
 const expectedUrl='./assets/furniture/meshy-room-v2/stove.modern.b2-proportions-f6ce72bd.glb';
 const expectedThumbnail='./assets/furniture/meshy-room-v2/thumbnails/stove.modern.b2-proportions-23838b5e.png';
 if(spec.sha256!=='f6ce72bdcca97c7187b073ec49c38b22f2ae1c4965968adb90315ea18d858b59'||spec.bytes!==302048||
  spec.authoredSpace!=='instance-local'||spec.height!==.987191409816742||spec.rotationY!==0||
  meshyFurnitureUrl(sku)!==expectedUrl||meshyFurnitureThumbnailUrl(sku)!==expectedThumbnail||
  spec.thumbnailSha256!=='23838b5ebd78a3bf8912542dae624b4582ad99137e9a7635103c4dd85b03a799')throw Error('Wrong exact proportional stove policy');
 if(fit.rotationX!==0||fit.rotationY!==0||['x','y','z'].some(k=>fit.scale[k]!==1||fit.offset[k]!==0))throw Error('Authored scene must keep its identity outer fit');
 const expectedSize=spec.bounds.max.map((v,k)=>v-spec.bounds.min[k]);
 if([fit.footprint.width,fit.footprint.height,fit.footprint.depth].some((v,k)=>Math.abs(v-expectedSize[k])>1e-10))throw Error('Wrong authored footprint receipt');
 const canvas=document.getElementById('canvas');
 const app=new pc.Application(canvas,{graphicsDeviceOptions:{antialias:true,alpha:true,preserveDrawingBuffer:true}});
 app.setCanvasFillMode(pc.FILLMODE_NONE,384,384);app.setCanvasResolution(pc.RESOLUTION_FIXED,384,384);
 app.scene.ambientLight=new pc.Color(.52,.52,.52);
 const views={'three-quarter':[2.4,1.9,-3.3],front:[.1,1.12,-4],side:[-3.3,1.65,-2.4]};
 const viewName=new URLSearchParams(location.search).get('view');
 if(!Object.hasOwn(views,viewName))throw Error('A declared startup view is required');
 const camera=new pc.Entity('Proportional stove preview camera');
 camera.addComponent('camera',{clearColor:new pc.Color(0,0,0,0),projection:pc.PROJECTION_ORTHOGRAPHIC,orthoHeight:.88,nearClip:.01,farClip:20});
 app.root.addChild(camera);
 camera.setPosition(...views[viewName]);camera.lookAt(.1,.46,0);
 for(const [name,intensity,rotation] of [['Key',2.2,[45,-25,0]],['Fill',.8,[30,135,0]]]){
  const light=new pc.Entity(name);light.addComponent('light',{type:'directional',color:new pc.Color(1,1,1),intensity,castShadows:false});
  app.root.addChild(light);light.setEulerAngles(...rotation);
 }
 const asset=new pc.Asset('exact proportional modern stove','container',{url:'/'+meshyFurnitureUrl(sku).replace(/^\.\//,'')});
 app.assets.add(asset);await new Promise((ok,fail)=>{asset.ready(ok);asset.on('error',fail);app.assets.load(asset)});
 const pivot=new pc.Entity('exact furniture fit'),model=asset.resource.instantiateRenderEntity();
 pivot.setLocalPosition(fit.offset.x,fit.offset.y,fit.offset.z);pivot.setLocalEulerAngles(fit.rotationX,fit.rotationY,0);
 model.setLocalScale(fit.scale.x,fit.scale.y,fit.scale.z);pivot.addChild(model);app.root.addChild(pivot);
 const meshes=model.findComponents('render').flatMap(c=>c.meshInstances);
 if(meshes.length!==5)throw Error('Expected one original body and four real feet');
 const records=[],points=[];
 for(const mi of meshes){
  const positions=[],indices=[];mi.mesh.getPositions(positions);mi.mesh.getIndices(indices);
  if(positions.some(p=>!Number.isFinite(p))||positions.length%3||indices.length%3)throw Error('Invalid real geometry');
  const matrix=mi.node.getWorldTransform();
  for(let i=0;i<positions.length;i+=3)points.push(matrix.transformPoint(new pc.Vec3(...positions.slice(i,i+3))).toArray());
  records.push({name:mi.node.name,vertices:positions.length/3,triangles:indices.length/3,
   worldScale:matrix.getScale().toArray(),worldPosition:matrix.getTranslation().toArray()});
 }
 const body=records.find(r=>r.name==='geometry_0');
 if(!body||body.vertices!==2717||body.triangles!==2746||body.worldScale.some(v=>Math.abs(v-.944)>2e-6))throw Error('Original body proportions were changed');
 if(records.reduce((n,r)=>n+r.vertices,0)!==2813||records.reduce((n,r)=>n+r.triangles,0)!==2794)throw Error('Unexpected mesh budget');
 const bounds={min:[0,1,2].map(k=>Math.min(...points.map(p=>p[k]))),max:[0,1,2].map(k=>Math.max(...points.map(p=>p[k])))};
 const expected=__BOUNDS__;
 for(const key of ['min','max'])if(bounds[key].some((v,k)=>Math.abs(v-expected[key][k])>2e-6))throw Error('Rendered authored-space bounds mismatch');
 const device=app.graphicsDevice,gl=device.gl;
 if(!gl||gl.isContextLost())throw Error('Expected live WebGL framebuffer');
 const beforeVersion=device.renderVersion,beforeFrame=app.frame;
 // This page owns one camera and one Application. Its camera was configured
 // before app.start(), so there is no previous camera image to carry forward.
 const rendered=new Promise(resolve=>{
  let completed=0;
  const listener=()=>{
   if(++completed===6){app.off('frameend',listener);resolve(completed)};
  };
  app.on('frameend',listener);
 });
 app.start();
 const completedFrameEnds=await rendered;
 app.autoRender=false;app.renderNextFrame=false;
 gl.finish();
 if(gl.isContextLost())throw Error('Lost framebuffer during capture');
 const position=camera.getPosition().toArray(),viewMatrix=Array.from(camera.camera.viewMatrix.data);
 if(position.some((v,k)=>Math.abs(v-views[viewName][k])>2e-6)||viewMatrix.some(v=>!Number.isFinite(v)))throw Error('Startup camera transform was not applied');
 if(device.renderVersion<beforeVersion+6||app.frame<beforeFrame+6)throw Error('Expected six complete normal application frames');
 const scopeMatrix=name=>Array.from(device.scope.resolve(name).getValue()||[]);
 const shaderViewMatrix=scopeMatrix('matrix_view'),shaderViewProjectionMatrix=scopeMatrix('matrix_viewProjection');
 const pngDataUrl=canvas.toDataURL('image/png');
 if(!pngDataUrl.startsWith('data:image/png;base64,'))throw Error('Canvas PNG readback failed');
 window.__stoveCapture={camera:{name:viewName,position,target:[.1,.46,0],orthoHeight:camera.camera.orthoHeight,viewMatrix},
  render:{captureSerial:1,freshApplication:true,cameraConfiguredBeforeStart:true,startupView:viewName,
   completedFrameEnds,beforeAppFrame:beforeFrame,afterAppFrame:app.frame,
   beforeRenderVersion:beforeVersion,afterRenderVersion:device.renderVersion,
   completedRenders:device.renderVersion-beforeVersion,
   capture:'one fresh page per view; normal app frameend, WebGL finish, canvas.toDataURL',
   autoRenderAtCapture:app.autoRender,shaderViewMatrix,shaderViewProjectionMatrix},pngDataUrl};
 window.__stoveReady={sku,vertices:2813,triangles:2794,modelSha256:spec.sha256,fit,bounds,records,engine:pc.version,geometryOnly:true,thumbnailAssetSha256:spec.thumbnailSha256};
})().catch(error=>{window.__stoveError=String(error);console.error(error)});
</script>'''.replace('__ASSET_URL__', json.dumps(ASSET_URL)).replace('__BOUNDS__', json.dumps(EXPECTED))

class Handler(http.server.SimpleHTTPRequestHandler):
 def __init__(self, *values, **kwargs):
  super().__init__(*values, directory=str(ROOT), **kwargs)
 def do_GET(self):
  if self.path.split('?', 1)[0] == '/modern-stove-thumb.html':
   data = HTML.encode()
   self.send_response(200)
   self.send_header('Content-Type', 'text/html')
   self.send_header('Content-Length', str(len(data)))
   self.end_headers()
   self.wfile.write(data)
  else:
   super().do_GET()

server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
out = ROOT.parent / 'evidence'
out.mkdir(exist_ok=True)
try:
 with sync_playwright() as p:
  browser = p.webkit.launch(timeout=30000)
  images, pixel_buffers, errors, view_receipts = [], [], [], []
  for view in ('three-quarter', 'front', 'side'):
   # Separate contexts/pages isolate the Application, camera, shader bindings,
   # WebGL state and canvas from every preceding view.
   context = browser.new_context(viewport={'width': 384, 'height': 384}, device_scale_factor=1)
   page = context.new_page()
   page_errors = []
   page.on('pageerror', lambda error, target=page_errors: target.append(str(error)))
   try:
    page.goto(f'http://127.0.0.1:{server.server_port}/modern-stove-thumb.html?view={view}')
    page.wait_for_function('window.__stoveReady||window.__stoveError', timeout=60000)
    assert not page.evaluate('window.__stoveError||null'), page.evaluate('window.__stoveError')
    view_receipt = page.evaluate('window.__stoveReady')
    assert view_receipt['engine'] == '2.24.1'
    captured = page.evaluate('window.__stoveCapture')
    assert captured['camera']['name'] == view and captured['render']['startupView'] == view
    assert captured['render']['freshApplication'] and captured['render']['cameraConfiguredBeforeStart']
    data = base64.b64decode(captured.pop('pngDataUrl').removeprefix('data:image/png;base64,'), validate=True)
    assert data[:8] == b'\x89PNG\r\n\x1a\n' and 2000 < len(data) < 300000
    pixels = png_rgba(data)
    visible = visible_pixels(pixels)
    opaque = sum(pixels[i] > 16 for i in range(3, len(pixels), 4))
    assert 1000 < opaque < 384*384-1000, 'Expected visible geometry and transparent margin'
    filename = 'stove.modern.b2-a3' + ('' if view == 'three-quarter' else '-' + view) + '.png'
    (out / filename).write_bytes(data)
    images.append({'file': filename, 'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest(),
     'pixelSha256': hashlib.sha256(pixels).hexdigest(), 'visiblePixels': opaque, **captured})
    pixel_buffers.append(visible)
    view_receipts.append({'view': view, 'receipt': view_receipt})
   finally:
    context.close()
   errors.extend(view+': '+error for error in page_errors)
  browser.close()
  assert not errors, errors
 receipt = dict(view_receipts[0]['receipt'])
 receipt.update({'freshPagePerView': True, 'viewReceipts': view_receipts})
 comparisons, capture_failures = compare_capture_views(images, pixel_buffers)
 receipt.update({'captureStatus': 'FAIL' if capture_failures else 'PASS', 'captureFailures': capture_failures,
  'captureComparisons': comparisons, 'captureGuard': {'changedPixelThreshold': 8, 'minimumChangedFraction': .02, 'minimumMeanPremultipliedRgbaDelta': 1},
  'sourceSha256': manifest['sourceSha256'], 'assetFile': manifest['assetFile'],
  'assetSha256': manifest['sha256'], 'assetBytes': manifest['bytes'], 'images': images,
  'sha256': images[0]['sha256'], 'bytes': images[0]['bytes'],
  'thumbnailAssetSha256': THUMBNAIL_SHA256, 'width': 384, 'height': 384, 'pageErrors': errors,
  'limitations': ['Asset-only actual render; no complete cooking-lifecycle or physical-iPhone qualification.']})
 (out / 'modern-stove-thumbnail.json').write_text(json.dumps(receipt, indent=2) + '\n')
 print('MODERN_STOVE_THUMBNAIL', json.dumps(receipt), flush=True)
 assert not capture_failures, capture_failures
finally:
 server.shutdown()
