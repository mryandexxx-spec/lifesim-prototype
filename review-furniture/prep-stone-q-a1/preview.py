#!/usr/bin/env python3
"""Bounded, exact-byte furniture authoring preview. Never edits runtime/assets.

Run inside the pinned project checkout, or pass --repo. PNGs are original
PlayCanvas framebuffer captures. This is not a gameplay/physical-device gate.
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import http.server
import importlib.metadata
import io
import itertools
import json
import math
import os
from pathlib import Path
import struct
import threading
import time
from urllib.parse import urlsplit

ENGINE_VERSION = "2.24.1"
PLAYWRIGHT_VERSION = "1.57.0"
PILLOW_VERSION = "11.3.0"
SIZE = 960
VIEWS = ("front", "side", "top", "three-quarter")
MAX_ASSET_BYTES = 20_000_000  # authoring input limit; NOT the production budget
MAX_SCENE_VERTICES = 300_000
MAX_SCENE_TRIANGLES = 100_000
PROP_PINS = {
    "assets/props/cutting-board-a2-528c764a.glb": (261868, "528c764a6e68ce6cb8cb6228f5ce2d96ffd6e9df7e69532a512fb7d4250a80eb"),
    "assets/props/prep-bowl-a1-0062fdf0.glb": (138536, "0062fdf0b5a4796bb3e7868e3e0217f1fbeded5b90cb9a0870024fff2066b485"),
    "assets/props/prep-vegetables-00d650fe.glb": (87028, "00d650fe49f50fd26ceb773dc376a0975480d1ad79a9744109534380c1f4f45d"),
    "assets/props/prep-grain-flour-ad45a511.glb": (110896, "ad45a511dfd3408ed086f8d24c37721ef51359dd405eaaf247479b8fbac5a0b7"),
    "assets/props/prep-grain-rice-93bd1826.glb": (122840, "93bd18261a99d24fa9983fa3a317ac3dcfa3137e673f99dde78031ba83dd6b07"),
    "assets/props/prep-grain-spaghetti-045bfb28.glb": (147604, "045bfb28740d42f3c3352416835da0dc5ce2ffe266c83a5b12844de34327c990"),
    "assets/props/prep-milk-354f087d.glb": (21052, "354f087d7b1480d88c1e14e3c983d31914894e32a96d13871b219bba531fb6a0"),
    "assets/props/prep-cream-be1d6ae4.glb": (42564, "be1d6ae4f3eacef196297fc1845d0b722877940283b19e599f91dcf07a77f05e"),
    "assets/props/prep-herbs-096892e9.glb": (137604, "096892e9b39120f809af793969bb27c3ff99efabcb36f1761a33786b4bc1989f"),
}
PROP_MODULES = (
    "src/prep-board-visual.mjs", "src/prep-bowl-visual.mjs",
    "src/prep-ingredients-visual.mjs", "src/kitchen.js",
    "src/meshy-furniture-visual.js",
)
ACCEPTED_CENTERS = {
    "board": [-.17, .9443504810333252, -.269],
    "bowl": [.26, .9448432922363281, -.21],
    "vegetables": [-.17, .9443504810333252, -.269],
    "flour": [-.17, .9449056386947632, .16],
    "rice": [-.17, .9449061155319214, .16],
    "spaghetti": [-.17, .9448984861373901, .16],
    "milk": [.3, .9446687698364258, .16],
    "cream": [.3, .9446591138839722, .16],
    "herbs": [.07, .9441643824951723, .16],
}


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def require(condition, message: str):
    if not condition:
        raise ValueError(message)


def finite_vector(value, count: int, label: str):
    require(isinstance(value, list) and len(value) == count, label + " shape")
    require(all(type(x) in (int, float) and math.isfinite(x) for x in value), label + " finite numbers")
    return value


def glb_receipt(data: bytes) -> dict:
    require(20 <= len(data) <= MAX_ASSET_BYTES, "Input outside bounded GLB byte limit")
    require(data[:4] == b"glTF" and struct.unpack_from("<I", data, 4)[0] == 2, "Expected GLB v2")
    require(struct.unpack_from("<I", data, 8)[0] == len(data), "GLB header length mismatch")
    chunks, offset = [], 12
    while offset < len(data):
        require(offset + 8 <= len(data), "Truncated GLB chunk header")
        length, kind = struct.unpack_from("<II", data, offset)
        require(length % 4 == 0 and offset + 8 + length <= len(data), "Invalid GLB chunk")
        chunks.append((kind, data[offset + 8:offset + 8 + length]))
        offset += 8 + length
    require(chunks and chunks[0][0] == 0x4E4F534A, "First GLB chunk must be JSON")
    doc = json.loads(chunks[0][1].decode("utf-8"))
    require(doc.get("asset", {}).get("version") == "2.0", "Expected glTF 2.0 asset")
    require(not {"KHR_draco_mesh_compression", "EXT_meshopt_compression"}.intersection(doc.get("extensionsRequired", []) + doc.get("extensionsUsed", [])),
            "Compressed source needs a separately pinned decoder; no external decoder download")
    for collection in ("buffers", "images"):
        for resource in doc.get(collection, []):
            uri = resource.get("uri")
            require(uri is None or isinstance(uri, str) and uri.startswith("data:"), "External GLB resources are not allowed")
    nodes, meshes, accessors = doc.get("nodes", []), doc.get("meshes", []), doc.get("accessors", [])
    require(len(nodes) <= 10000, "Too many source nodes")
    scenes, scene_index = doc.get("scenes", []), doc.get("scene", 0)
    require(type(scene_index) is int and 0 <= scene_index < len(scenes), "Missing active glTF scene")
    counts = {"nodeInstances": 0, "meshInstances": 0, "primitiveInstances": 0, "vertices": 0, "triangles": 0}
    active_nodes = []

    def accessor_count(index):
        require(type(index) is int and 0 <= index < len(accessors), "Invalid accessor reference")
        count = accessors[index].get("count")
        require(type(count) is int and count > 0, "Invalid accessor count")
        return count

    def walk(index, parents):
        require(type(index) is int and 0 <= index < len(nodes) and index not in parents, "Invalid/cyclic node reference")
        node = nodes[index]
        require("skin" not in node, "Preview is for rigid furniture; skinned source is outside scope")
        for field, length in (("matrix", 16), ("translation", 3), ("rotation", 4), ("scale", 3)):
            if field in node:
                finite_vector(node[field], length, "node " + field)
        counts["nodeInstances"] += 1
        require(counts["nodeInstances"] <= 10000, "Too many active scene node instances")
        active_nodes.append({"index": index, "name": node.get("name"), "mesh": node.get("mesh"),
                             **{k: node[k] for k in ("matrix", "translation", "rotation", "scale") if k in node}})
        if "mesh" in node:
            mesh_index = node["mesh"]
            require(type(mesh_index) is int and 0 <= mesh_index < len(meshes), "Invalid mesh reference")
            counts["meshInstances"] += 1
            for primitive in meshes[mesh_index].get("primitives", []):
                require(primitive.get("mode", 4) == 4, "Only actual triangle primitives are in this bounded preview")
                position = primitive.get("attributes", {}).get("POSITION")
                vertices = accessor_count(position)
                require(accessors[position].get("type") == "VEC3", "POSITION must be VEC3")
                indices = accessor_count(primitive["indices"]) if "indices" in primitive else vertices
                require(indices % 3 == 0, "Triangle count is not integral")
                counts["primitiveInstances"] += 1
                counts["vertices"] += vertices
                counts["triangles"] += indices // 3
        require(counts["vertices"] <= MAX_SCENE_VERTICES and counts["triangles"] <= MAX_SCENE_TRIANGLES,
                "Input exceeds bounded authoring scene budget; this is not the mobile production budget")
        for child in node.get("children", []):
            walk(child, parents | {index})

    for root in scenes[scene_index].get("nodes", []):
        walk(root, set())
    require(counts["vertices"] and counts["triangles"], "No active scene triangles")
    return {"bytes": len(data), "sha256": sha256(data), "sceneIndex": scene_index,
            "declaredScene": counts, "activeNodes": active_nodes,
            "materials": len(doc.get("materials", [])), "images": len(doc.get("images", [])),
            "animations": len(doc.get("animations", [])), "embeddedResourcesOnly": True}


def transform_receipt(path: Path | None, asset_sha: str) -> dict:
    identity = {"translation": [0, 0, 0], "rotationEulerDegrees": [0, 0, 0], "uniformScale": 1}
    if path is None:
        return {"applied": identity, "measurementRef": None, "mode": "explicit identity; no automatic fit"}
    data = path.read_bytes()
    require(len(data) <= 100000, "Transform receipt is too large")
    receipt = json.loads(data)
    require(receipt.get("schema") == "lifesim.preview-transform.v1", "Wrong measured transform schema")
    require(receipt.get("sourceSha256") == asset_sha, "Measured transform belongs to another source")
    require(isinstance(receipt.get("measurementRef"), str) and 0 < len(receipt["measurementRef"]) <= 2048,
            "Measured transform requires an evidence reference")
    transform = receipt.get("transform")
    require(isinstance(transform, dict) and set(transform) == set(identity), "Transform must explicitly declare translation, rotationEulerDegrees and uniformScale")
    finite_vector(transform["translation"], 3, "translation")
    finite_vector(transform["rotationEulerDegrees"], 3, "rotationEulerDegrees")
    scale = transform["uniformScale"]
    require(type(scale) in (int, float) and math.isfinite(scale) and scale > 0, "Uniform scale must be finite and positive")
    return {"applied": transform, "measurementRef": receipt["measurementRef"],
            "receiptSha256": sha256(data), "mode": "measured outer wrapper; imported node TRS preserved"}


HTML = r'''<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">
<style>html,body{margin:0;width:960px;height:960px;background:#eeeae2;overflow:hidden}canvas{display:block;width:960px;height:960px}</style>
<canvas id="canvas" width="960" height="960"></canvas>
<script type="importmap">{"imports":{"playcanvas":"__ENGINE_URL__"}}</script>
<script>
window.__previewError=null;
addEventListener('error',e=>{window.__previewError=String(e.error||e.message)});
addEventListener('unhandledrejection',e=>{window.__previewError=String(e.reason)});
</script>
<script type="module">
import * as pc from '__ENGINE_URL__';
const C=__CONFIG__;
(async()=>{
 const ensure=(ok,message)=>{if(!ok)throw Error(message)};
 ensure(pc.version===C.engineVersion,'Unexpected PlayCanvas version');
 const query=new URLSearchParams(location.search),view=query.get('view'),mode=query.get('mode');
 ensure(C.views.includes(view)&&C.modes.includes(mode),'Undeclared camera/scene mode');
 const canvas=document.getElementById('canvas');
 const app=new pc.Application(canvas,{graphicsDeviceOptions:{antialias:true,alpha:true,preserveDrawingBuffer:true}});
 app.setCanvasFillMode(pc.FILLMODE_NONE,960,960);app.setCanvasResolution(pc.RESOLUTION_FIXED,960,960);
 app.scene.ambientLight=new pc.Color(.70,.70,.70);
 const previewLights=[];
 for(const [name,intensity,rotation] of [['Key',.30,[45,-25,0]],['Fill',.12,[30,135,0]]]){
  const light=new pc.Entity(name);light.addComponent('light',{type:'directional',color:new pc.Color(1,1,1),intensity,castShadows:false});
  app.root.addChild(light);light.setEulerAngles(...rotation);previewLights.push(light);
 }
 const bytes=await fetch(C.assetUrl).then(r=>{ensure(r.ok,'Asset fetch failed');return r.arrayBuffer()});
 ensure(bytes.byteLength===C.asset.bytes,'Browser asset byte count differs');
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(v=>v.toString(16).padStart(2,'0')).join('');
 ensure(digest===C.asset.sha256,'Browser asset SHA256 differs');
 const asset=new pc.Asset('exact candidate '+C.asset.sha256,'container',{url:C.assetUrl});
 app.assets.add(asset);await new Promise((ok,fail)=>{asset.ready(ok);asset.once('error',fail);app.assets.load(asset)});
 const fixture=new pc.Entity('QA canonical instance-local fixture'),wrapper=new pc.Entity('Measured source transform');
 app.root.addChild(fixture);fixture.addChild(wrapper);
 wrapper.setLocalPosition(...C.transform.translation);wrapper.setLocalEulerAngles(...C.transform.rotationEulerDegrees);
 wrapper.setLocalScale(C.transform.uniformScale,C.transform.uniformScale,C.transform.uniformScale);
 const model=asset.resource.instantiateRenderEntity();wrapper.addChild(model);
 // Never set the imported model root scale: the source hierarchy owns its TRS.
 const enabled=node=>{for(let n=node;n;n=n.parent)if(!n.enabled)return false;return true};
 const box=()=>({min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]});
 function add(bounds,p){const a=[p.x,p.y,p.z];ensure(a.every(Number.isFinite),'Nonfinite transformed vertex');for(let k=0;k<3;k++){bounds.min[k]=Math.min(bounds.min[k],a[k]);bounds.max[k]=Math.max(bounds.max[k],a[k])}}
 function geometry(root,reference=null){
  const inverse=reference?new pc.Mat4().copy(reference.getWorldTransform()).invert():null;
  const total=box(),records=[];let vertices=0,triangles=0;
  const materials=new Set();
  for(const component of root.findComponents('render')){
   if(!component.enabled||!enabled(component.entity))continue;
   for(const mi of component.meshInstances||[]){
    if(mi.visible===false||!enabled(mi.node))continue;
    const positions=[],indices=[];mi.mesh.getPositions(positions);mi.mesh.getIndices(indices);
    ensure(positions.length>0&&positions.length%3===0&&positions.every(Number.isFinite),'Invalid real positions');
    const count=positions.length/3;
    ensure(indices.every(i=>Number.isInteger(i)&&i>=0&&i<count),'Invalid real indices');
    const triangleCount=(indices.length||count)/3;ensure(Number.isInteger(triangleCount),'Invalid real triangle count');
    const matrix=mi.node.getWorldTransform(),bounds=box(),v=new pc.Vec3();
    for(let i=0;i<positions.length;i+=3){v.set(positions[i],positions[i+1],positions[i+2]);matrix.transformPoint(v,v);if(inverse)inverse.transformPoint(v,v);add(bounds,v);add(total,v)}
    records.push({node:mi.node.name,material:mi.material?.name??null,vertices:count,triangles:triangleCount,
     indexed:indices.length>0,bounds,worldMatrix:Array.from(matrix.data),worldScale:matrix.getScale().toArray()});
    materials.add(mi.material);vertices+=count;triangles+=triangleCount;
   }
  }
  ensure(records.length>0,'No visible real scene meshes');
  return {meshInstances:records.length,vertices,triangles,materials:materials.size,bounds:total,records};
 }
 const sourceScene=geometry(model,wrapper),cabinetScene=geometry(model);
 ensure(sourceScene.meshInstances===C.asset.declaredScene.primitiveInstances,'Imported primitive instances differ from source active scene');
 ensure(sourceScene.vertices===C.asset.declaredScene.vertices&&sourceScene.triangles===C.asset.declaredScene.triangles,'Imported scene geometry counts differ from source');
 let props=null;
 if(mode==='with-props'){
  const board=await import('/src/prep-board-visual.mjs'),bowl=await import('/src/prep-bowl-visual.mjs'),ingredients=await import('/src/prep-ingredients-visual.mjs');
  const {markFurnitureOverlay:mark}=await import('/src/meshy-furniture-visual.js');
  const bowlFallback=new pc.Entity('QA disabled bowl fallback'),ingredientFallback=new pc.Entity('QA disabled ingredient fallback');
  fixture.addChild(bowlFallback);fixture.addChild(ingredientFallback);bowlFallback.enabled=false;ingredientFallback.enabled=false;
  board.attachPrepBoard(pc,app,fixture,mark);bowl.attachPrepBowl(pc,app,fixture,bowlFallback,mark);
  ingredients.attachPrepIngredients(pc,app,fixture,ingredientFallback,mark);
  const expected=ingredients.prepIngredientPlan(C.recipe);
  ensure(expected.length>0,'Recipe has no accepted ingredient plan');
  const until=performance.now()+45000;
  while(!(board.prepBoardReceipt(pc,fixture).ready&&bowl.prepBowlReceipt(pc,fixture).ready&&ingredients.prepIngredientsReceipt(pc,fixture)?.ready)){
   ensure(performance.now()<until,'Accepted props did not become ready');await new Promise(ok=>setTimeout(ok,20));
  }
  const stroke=board.beginPrepBoardStroke(fixture);ensure(!stroke.waiting&&stroke.layout===board.PREP_BOARD,'Accepted board selection failed');
  ensure(board.syncPrepBoard(fixture,true),'Accepted board is not visible');
  ensure(bowl.syncPrepBowl(fixture,bowlFallback,true),'Accepted bowl is not visible');
  ingredients.syncPrepIngredients(fixture,ingredientFallback,true,true,C.recipe,false);
  const b=board.prepBoardReceipt(pc,fixture),w=bowl.prepBowlReceipt(pc,fixture),i=ingredients.prepIngredientsReceipt(pc,fixture);
  ensure(b.ready&&b.visible&&w.ready&&w.visible&&!w.fallbackVisible,'Accepted prop admission failed');
  ensure(i?.ready&&!i.failed.length&&!i.fallbackVisible&&JSON.stringify([...i.plan].sort())===JSON.stringify([...expected].sort()),'Ingredient plan/admission failed');
  ensure(JSON.stringify(i.props.map(p=>p.key).sort())===JSON.stringify([...expected].sort()),'Visible recipe props differ');
  props={recipe:C.recipe,board:b,bowl:w,ingredients:i,
   poses:{board:[...board.PREP_BOARD.center],bowl:[...bowl.PREP_BOWL.center],ingredients:Object.fromEntries(expected.map(k=>[k,[...ingredients.INGREDIENT_PROPS[k].center]]))},
   sourceUrls:{board:board.PREP_BOARD.url,bowl:bowl.PREP_BOWL.url,ingredients:Object.fromEntries(expected.map(k=>[k,ingredients.INGREDIENT_PROPS[k].url]))},
   ownership:'Actual native attach/sync modules on one identity fixture; no actor/action simulation'};
 }
 const scene=geometry(fixture),center=scene.bounds.min.map((v,k)=>(v+scene.bounds.max[k])/2);
 const half=scene.bounds.max.map((v,k)=>(v-scene.bounds.min[k])/2),radius=Math.hypot(...half);
 ensure(Number.isFinite(radius)&&radius>1e-8,'Degenerate scene bounds');
 const perspective=view==='three-quarter',fov=35,distance=perspective?radius/Math.sin(fov*Math.PI/360)*1.20:radius*3+1;
 const camera=new pc.Entity('Exact '+view+' camera');
 camera.addComponent('camera',{clearColor:new pc.Color(0,0,0,0),projection:perspective?pc.PROJECTION_PERSPECTIVE:pc.PROJECTION_ORTHOGRAPHIC,
  orthoHeight:radius*1.14,fov,nearClip:Math.max(.0001,distance-radius*2),farClip:distance+radius*3+1});
 app.root.addChild(camera);
 const directions={front:[0,0,-1],side:[1,0,0],top:[0,1,0],'three-quarter':[2.4,1.9,-3.3]};
 const direction=directions[view],norm=Math.hypot(...direction),position=center.map((v,k)=>v+direction[k]/norm*distance);
 camera.setPosition(...position);
 if(view==='top')camera.setEulerAngles(-90,0,0); // Looks down -Y; image-up is -Z. No collinear lookAt up vector.
 else camera.lookAt(...center);
 const device=app.graphicsDevice,gl=device.gl;ensure(gl&&!gl.isContextLost(),'Live WebGL framebuffer required');
 const beforeVersion=device.renderVersion,beforeFrame=app.frame;
 const rendered=new Promise(resolve=>{let completed=0;const listener=()=>{if(++completed===6){app.off('frameend',listener);resolve(completed)}};app.on('frameend',listener)});
 app.start();const completedFrameEnds=await rendered;
 app.autoRender=false;app.renderNextFrame=false;gl.finish();
 ensure(!gl.isContextLost(),'Lost framebuffer during capture');
 ensure(device.renderVersion>=beforeVersion+6&&app.frame>=beforeFrame+6,'Six complete normal frames required');
 const actualPosition=camera.getPosition().toArray(),viewMatrix=Array.from(camera.camera.viewMatrix.data),projectionMatrix=Array.from(camera.camera.projectionMatrix.data);
 ensure(actualPosition.every((v,k)=>Math.abs(v-position[k])<=Math.max(1e-5,Math.abs(position[k])*1e-6)),'Wrong startup camera position');
 ensure([...viewMatrix,...projectionMatrix].every(Number.isFinite),'Nonfinite camera matrices');
 const scopeMatrix=name=>Array.from(device.scope.resolve(name).getValue()||[]);
 const pngDataUrl=canvas.toDataURL('image/png');ensure(pngDataUrl.startsWith('data:image/png;base64,'),'Canvas PNG readback failed');
 window.__previewResult={mode,view,engine:pc.version,assetSha256:digest,assetBytes:bytes.byteLength,
  sourceScene,cabinetScene,scene,props,outerTransform:C.transform,
  camera:{name:view,position:actualPosition,target:center,projection:perspective?'perspective':'orthographic',fov:perspective?fov:null,
   orthoHeight:perspective?null:camera.camera.orthoHeight,nearClip:camera.camera.nearClip,farClip:camera.camera.farClip,viewMatrix,projectionMatrix},
  render:{freshApplication:true,cameraConfiguredBeforeStart:true,completedFrameEnds,beforeAppFrame:beforeFrame,afterAppFrame:app.frame,
   beforeRenderVersion:beforeVersion,afterRenderVersion:device.renderVersion,completedRenders:device.renderVersion-beforeVersion,
   shaderViewMatrix:scopeMatrix('matrix_view'),shaderViewProjectionMatrix:scopeMatrix('matrix_viewProjection'),
   capture:'one fresh page per view/mode; normal frameend; WebGL finish; original canvas.toDataURL',
   lighting:{ambient:[app.scene.ambientLight.r,app.scene.ambientLight.g,app.scene.ambientLight.b],
    directional:previewLights.map(e=>({name:e.name,intensity:e.light.intensity,
     color:[e.light.color.r,e.light.color.g,e.light.color.b],rotationEulerDegrees:e.getLocalEulerAngles().toArray(),castShadows:e.light.castShadows})),
    purpose:'Neutral bounded studio light for material review; source materials intact; no pixel retouch'},autoRenderAtCapture:app.autoRender},pngDataUrl};
})().catch(error=>{window.__previewError=String(error);console.error(error)});
</script>'''


def arguments():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--asset", type=Path, required=True, help="Exact GLB; relative paths resolve against --repo")
    parser.add_argument("--sha", required=True, help="Required expected SHA256 of that GLB")
    parser.add_argument("--repo", type=Path, default=Path.cwd(), help="Pinned project checkout; defaults to current directory")
    parser.add_argument("--transform-receipt", type=Path, help="Explicit measured uniform wrapper transform JSON")
    parser.add_argument("--with-props", action="store_true", help="Also capture four separate native-props scenes; does not replace cabinet-alone views")
    parser.add_argument("--recipe", default="cook.herb-soup", help="Existing native ingredient recipe plan for --with-props")
    parser.add_argument("--out", type=Path, default=Path("artifacts/b23-preview"), help="Fresh output directory; existing preview evidence is never overwritten")
    parser.add_argument("--timeout-seconds", type=int, default=300, help="Total browser budget, 30..600 seconds")
    return parser.parse_args()


def run(args) -> dict:
    repo, out = args.repo.resolve(), args.out.resolve()
    require(not out.exists() or not any(out.glob("preview-*")), "Output already contains preview evidence; use a fresh --out directory")
    asset_path = args.asset.resolve() if args.asset.is_absolute() else (repo / args.asset).resolve()
    require(len(args.sha) == 64 and all(c in "0123456789abcdef" for c in args.sha), "--sha must be a lowercase SHA256")
    require(30 <= args.timeout_seconds <= 600, "Browser timeout must be 30..600 seconds")
    require(asset_path.stat().st_size <= MAX_ASSET_BYTES, "Input exceeds authoring byte budget")
    asset_bytes = asset_path.read_bytes()
    require(sha256(asset_bytes) == args.sha, "Exact input SHA256 mismatch")
    source = glb_receipt(asset_bytes)
    transform = transform_receipt(args.transform_receipt, args.sha)
    package = json.loads((repo / "package.json").read_text())
    require(package.get("devDependencies", {}).get("playcanvas") == ENGINE_VERSION, "Repo must pin PlayCanvas 2.24.1")
    engine_path = repo / "vendor/playcanvas.mjs"
    if not engine_path.is_file():
        engine_path = repo / "node_modules/playcanvas/build/playcanvas.mjs"
    require(engine_path.is_file(), "Pinned PlayCanvas module missing; prepare npm ci before rendering")
    engine_url = "/" + engine_path.relative_to(repo).as_posix()
    dependencies = {"engine": {"version": ENGINE_VERSION, "path": engine_url, "sha256": sha256(engine_path.read_bytes())},
                    "props": {}, "modules": {}}
    if args.with_props:
        for relative, (length, expected) in PROP_PINS.items():
            data = (repo / relative).read_bytes()
            require(len(data) == length and sha256(data) == expected, "Accepted prop identity changed: " + relative)
            dependencies["props"][relative] = {"bytes": length, "sha256": expected}
        for relative in PROP_MODULES:
            data = (repo / relative).read_bytes()
            dependencies["modules"][relative] = {"bytes": len(data), "sha256": sha256(data)}
    require(importlib.metadata.version("playwright") == PLAYWRIGHT_VERSION, "Use pinned Playwright 1.57.0")
    require(importlib.metadata.version("Pillow") == PILLOW_VERSION, "Use pinned Pillow 11.3.0 for read-only PNG checks")
    from playwright.sync_api import sync_playwright
    from PIL import Image

    modes = ("cabinet", "with-props") if args.with_props else ("cabinet",)
    config = {"engineVersion": ENGINE_VERSION, "assetUrl": "/__preview_asset.glb?sha=" + args.sha,
              "asset": source, "transform": transform["applied"], "views": VIEWS, "modes": modes, "recipe": args.recipe}
    serialized = json.dumps(config, ensure_ascii=True).replace("<", "\\u003c")
    html = HTML.replace("__ENGINE_URL__", engine_url).replace("__CONFIG__", serialized).encode()

    class Handler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *values, **kwargs):
            super().__init__(*values, directory=str(repo), **kwargs)

        def log_message(self, *_):
            pass

        def do_GET(self):
            path = urlsplit(self.path).path
            payload = html if path == "/__preview.html" else asset_bytes if path == "/__preview_asset.glb" else None
            if payload is None:
                return super().do_GET()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8" if path.endswith(".html") else "model/gltf-binary")
            self.send_header("Content-Length", str(len(payload)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(payload)

    out.mkdir(parents=True, exist_ok=True)
    receipt = {"schema": "lifesim.candidate-preview.v1", "status": "RUNNING", "scope": "asset-authoring diagnostic only",
               "source": source, "sourceFile": asset_path.name, "transform": transform, "dependencies": dependencies,
               "width": SIZE, "height": SIZE, "views": list(VIEWS), "modes": list(modes), "recipe": args.recipe if args.with_props else None,
               "ci": {"sha": os.environ.get("GITHUB_SHA"), "runId": os.environ.get("GITHUB_RUN_ID"), "attempt": os.environ.get("GITHUB_RUN_ATTEMPT")},
               "images": [], "comparisons": [], "warnings": [], "errors": [],
               "limits": ["No production policy change or model admission", "No source image manipulation or 2D composition",
                          "No actor, knife grip, animation, body collision or lifecycle qualification", "No physical iPhone test",
                          "A symmetric model may legitimately produce similar orthographic pixels; camera/render receipts are retained"]}
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    deadline = time.monotonic() + args.timeout_seconds

    def remaining():
        milliseconds = int((deadline - time.monotonic()) * 1000)
        require(milliseconds > 0, "Total bounded browser budget exceeded")
        return min(milliseconds, 60000)

    try:
        with sync_playwright() as playwright:
            browser = playwright.webkit.launch(timeout=min(30000, remaining()))
            receipt["browser"] = {"engine": "WebKit", "version": browser.version, "playwright": PLAYWRIGHT_VERSION}
            try:
                for mode in modes:
                    for view in VIEWS:
                        context = browser.new_context(viewport={"width": SIZE, "height": SIZE}, device_scale_factor=1)
                        errors, requests = [], []
                        try:
                            page = context.new_page()
                            page.on("pageerror", lambda e, sink=errors: sink.append(str(e)))
                            page.on("requestfailed", lambda r, sink=requests: sink.append({"url": r.url, "failure": r.failure}))

                            def local_only(route):
                                parsed = urlsplit(route.request.url)
                                if parsed.scheme in ("data", "blob") or parsed.scheme == "http" and parsed.hostname == "127.0.0.1" and parsed.port == server.server_port:
                                    route.continue_()
                                else:
                                    errors.append("External request blocked: " + route.request.url)
                                    route.abort()

                            page.route("**/*", local_only)
                            page.goto(f"http://127.0.0.1:{server.server_port}/__preview.html?mode={mode}&view={view}", timeout=remaining())
                            page.wait_for_function("window.__previewResult||window.__previewError", timeout=remaining())
                            require(not page.evaluate("window.__previewError"), str(page.evaluate("window.__previewError")))
                            captured = page.evaluate("window.__previewResult")
                            require(not errors and not requests, "Page/network errors: " + json.dumps([errors, requests]))
                            require(captured["mode"] == mode and captured["view"] == view, "Capture identity mismatch")
                            require(captured["assetSha256"] == args.sha and captured["assetBytes"] == len(asset_bytes), "Rendered asset identity mismatch")
                            if mode == "with-props":
                                props = captured["props"]
                                urls = props["sourceUrls"]
                                for url in (urls["board"], urls["bowl"], *urls["ingredients"].values()):
                                    require(url.removeprefix("./") in PROP_PINS, "Native module selected an unaccepted prop: " + url)
                                positions = {"board": props["poses"]["board"], "bowl": props["poses"]["bowl"], **props["poses"]["ingredients"]}
                                for key, position in positions.items():
                                    require(key in ACCEPTED_CENTERS and len(position) == 3 and all(abs(a - b) < 1e-10 for a, b in zip(position, ACCEPTED_CENTERS[key])),
                                            "Accepted prop pose changed: " + key)
                            png = base64.b64decode(captured.pop("pngDataUrl").removeprefix("data:image/png;base64,"), validate=True)
                            require(png[:8] == b"\x89PNG\r\n\x1a\n" and 2000 < len(png) < 8_000_000, "Invalid/unbounded original PNG")
                            with Image.open(io.BytesIO(png)) as image:
                                require(image.size == (SIZE, SIZE) and image.format == "PNG", "Wrong capture size/format")
                                rgba = image.convert("RGBA").tobytes()  # analysis only; never saved/re-encoded
                            visible = sum(alpha > 16 for alpha in rgba[3::4])
                            require(SIZE * SIZE * .005 < visible < SIZE * SIZE * .98, "Expected visible geometry with framing margin")
                            filename = f"preview-{args.sha[:8]}-{mode}-{view}.png"
                            (out / filename).write_bytes(png)  # exact original browser bytes
                            receipt["images"].append({"file": filename, "bytes": len(png), "sha256": sha256(png),
                                                      "pixelSha256": sha256(rgba), "visiblePixels": visible, **captured})
                            print("B23_PREVIEW_IMAGE", json.dumps({"file": filename, "sha256": sha256(png), "view": view, "mode": mode}), flush=True)
                        finally:
                            context.close()
                for mode in modes:
                    images = [item for item in receipt["images"] if item["mode"] == mode]
                    require(len(images) == 4 and {item["view"] for item in images} == set(VIEWS), "Missing declared camera captures")
                    for first, second in itertools.combinations(images, 2):
                        delta = max(abs(a - b) for a, b in zip(first["camera"]["viewMatrix"], second["camera"]["viewMatrix"]))
                        require(delta > .05, "Camera view matrices are not distinct")
                        same_pixels = first["pixelSha256"] == second["pixelSha256"]
                        receipt["comparisons"].append({"mode": mode, "first": first["view"], "second": second["view"],
                                                       "maximumViewMatrixDelta": delta, "duplicateDecodedPixels": same_pixels})
                        if same_pixels:
                            receipt["warnings"].append(f"Review symmetry/capture: {mode} {first['view']} / {second['view']} have identical pixels despite distinct cameras")
                receipt["status"] = "CAPTURED"
            finally:
                browser.close()
    except Exception as error:
        receipt["status"] = "FAILED"
        receipt["errors"].append(str(error))
        raise
    finally:
        server.shutdown()
        server.server_close()
        (out / "preview-receipt.json").write_text(json.dumps(receipt, ensure_ascii=False, indent=2) + "\n")
    return receipt


if __name__ == "__main__":
    args = arguments()
    try:
        result = run(args)
        print("B23_PREVIEW_RECEIPT", json.dumps({"status": result["status"], "sourceSha256": result["source"]["sha256"],
                                                "images": len(result["images"]), "warnings": result["warnings"]}), flush=True)
    except Exception as error:
        # A preflight failure still has a small exact-input receipt. Never
        # overwrite evidence from a previous invocation in a reused folder.
        out = args.out.resolve()
        if not (out / "preview-receipt.json").exists():
            out.mkdir(parents=True, exist_ok=True)
            (out / "preview-receipt.json").write_text(json.dumps({
                "schema": "lifesim.candidate-preview.v1", "status": "FAILED",
                "scope": "preflight; browser capture not completed", "expectedSourceSha256": args.sha,
                "sourceFile": args.asset.name, "errors": [str(error)], "images": []
            }, indent=2) + "\n")
        raise SystemExit("B23_PREVIEW_FAILED " + str(error))
