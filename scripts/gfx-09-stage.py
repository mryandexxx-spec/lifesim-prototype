#!/usr/bin/env python3
"""Build the additive, CI-only GFX-09 scene from an already verified site.

This script is deliberately pinned to the admitted PUBLIC baseline. It neither
rewrites production files nor creates a new save namespace. The resulting page
must run only in fresh CI browser contexts; it is not a Pages deploy artifact.
Runtime verification belongs to the dedicated GitHub workflow.
"""

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path
from urllib.parse import urljoin, urlsplit


BASELINE_HEAD = "6a2717f97c30db84f315bd08e2bbad79e7d13199"
BASELINE_TREE = "89ae16a8c5f9de46c2db472abe44bd153f6fb727"
PINNED = {
    "index.html": {
        "sha256": "1a2981d0dca6232be904e0a228a95c17b2791cc1299be260e698ea2d1a0e2fc3",
        "bytes": 98830,
    },
    "src/game.js": {
        "sha256": "6edb399bba2ebbe521bc04cc107ba79b4f08c0ea4e118af27e54aae4ec65310c",
        "bytes": 746560,
    },
    "src/cas-portrait-capture.mjs": {
        "sha256": "6e4b7e2c5df35dfa29647eb012679965f17eb7d693f1670b6bfad9fe9cecdfd2",
        "bytes": 9244,
    },
    "src/cas-studio-host.mjs": {
        "sha256": "42e48b8f72706e6294a0613168fe246be84c3ae8ba12fb30fe4d76ebccc76a19",
        "bytes": 15035,
    },
    "src/cas-studio-preview.mjs": {
        "sha256": "c4f24a57e86d7a031278a55a8ab18e652ab5c69d29047a2180b5a7a0836b944f",
        "bytes": 14018,
    },
    "vendor/playcanvas.mjs": {
        "sha256": "93350c8b02595872b6efc975185ceb4544e890122a2169b5f423fe51b9c80994",
        "bytes": 4366755,
    },
}
MODULE_OUTPUTS = {
    "src/game.js": "gfx09/game.js",
    "src/cas-portrait-capture.mjs": "gfx09/cas-portrait-capture.mjs",
    "src/cas-studio-host.mjs": "gfx09/cas-studio-host.mjs",
    "src/cas-studio-preview.mjs": "gfx09/cas-studio-preview.mjs",
}
IMPORT_COUNTS = {
    "src/game.js": (204, 1),
    "src/cas-portrait-capture.mjs": (0, 0),
    "src/cas-studio-host.mjs": (5, 0),
    "src/cas-studio-preview.mjs": (8, 0),
}
CAS_ALIASES = {
    "/src/cas-portrait-capture.mjs": "/gfx09/cas-portrait-capture.mjs",
    "/src/cas-portrait-capture.mjs?v=portrait3": "/gfx09/cas-portrait-capture.mjs",
    "/src/cas-studio-host.mjs": "/gfx09/cas-studio-host.mjs",
    "/src/cas-studio-host.mjs?v=studio-safety3-morph1-face1": "/gfx09/cas-studio-host.mjs",
    "/src/cas-studio-preview.mjs": "/gfx09/cas-studio-preview.mjs",
    "/src/cas-studio-preview.mjs?v=studio-recovery1-morph1-face1": "/gfx09/cas-studio-preview.mjs",
}
STATIC_IMPORT = re.compile(r"\bfrom\s+(['\"])(\.[^'\"\r\n]+)\1")
DYNAMIC_IMPORT = re.compile(r"\bimport\s*\(\s*(['\"])(\.[^'\"\r\n]+)\1\s*\)")
SIDE_EFFECT_IMPORT = re.compile(r"^\s*import\s+(['\"])(\.[^'\"\r\n]+)\1", re.M)


def fail(message):
    raise RuntimeError(message)


def digest_bytes(data):
    return {"sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data)}


def digest_file(path):
    digest = hashlib.sha256()
    size = 0
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            size += len(chunk)
            digest.update(chunk)
    return {"sha256": digest.hexdigest(), "bytes": size}


def snapshot(root):
    result = {}
    for path in sorted(root.rglob("*")):
        if path.is_symlink():
            fail("Site contains a symlink: " + path.relative_to(root).as_posix())
        if path.is_file():
            result[path.relative_to(root).as_posix()] = digest_file(path)
        elif not path.is_dir():
            fail("Site contains a non-regular entry: " + str(path))
    return result


def replace_once(source, path, label, old, new, changes):
    count = source.count(old)
    if count != 1:
        fail(f"{path}: {label}: expected one anchor, found {count}")
    changes.append({
        "file": path,
        "id": label,
        "count": 1,
        "oldAnchorSha256": digest_bytes(old.encode("utf-8"))["sha256"],
        "newAnchorSha256": digest_bytes(new.encode("utf-8"))["sha256"],
    })
    return source.replace(old, new, 1)


def prepend_runtime_import(source, path, names, changes):
    if "/gfx09/runtime.mjs" in source:
        fail(path + ": unexpected pre-existing lab runtime import")
    line = "import {" + ",".join(names) + "} from '/gfx09/runtime.mjs';\n"
    changes.append({"file": path, "id": "staged-runtime-import", "exports": names})
    return line + source


def relocate_imports(source, path, changes):
    expected_static, expected_dynamic = IMPORT_COUNTS[path]
    if "import.meta" in source or SIDE_EFFECT_IMPORT.search(source):
        fail(path + ": unsupported relocation contract")
    rewrites = []

    def rewrite(match):
        old = match.group(2)
        new = urljoin("/" + path, old)
        if not new.startswith(("/src/", "/a5-preview/")):
            fail(path + ": import escaped admitted roots: " + old)
        rewrites.append({"from": old, "to": new})
        return match.group(0).replace(old, new, 1)

    source, static_count = STATIC_IMPORT.subn(rewrite, source)
    source, dynamic_count = DYNAMIC_IMPORT.subn(rewrite, source)
    if (static_count, dynamic_count) != (expected_static, expected_dynamic):
        fail(path + ": relative import count differs from pinned source")
    if STATIC_IMPORT.search(source) or DYNAMIC_IMPORT.search(source):
        fail(path + ": relative import remains after relocation")
    changes.append({
        "file": path,
        "id": "relocate-module-specifiers",
        "static": static_count,
        "dynamic": dynamic_count,
        "rewrites": rewrites,
    })
    return source


def stage_portrait(source, changes):
    path = "src/cas-portrait-capture.mjs"
    source = prepend_runtime_import(
        source, path, ["graphicsLost", "claimPortrait", "readWebgpuPortrait"], changes
    )
    source = replace_once(source, path, "claim-gpu-portrait-lifetime",
        " const device=app.graphicsDevice,composition=app.scene.layers;\n",
        " const device=app.graphicsDevice,composition=app.scene.layers;\n"
        " if(graphicsLost(device)){report('device-lost');return null;}\n"
        " const releasePortrait=claimPortrait(app);\n"
        " if(!releasePortrait){report('portrait-busy');return null;}\n", changes)
    source = replace_once(source, path, "async-webgpu-readback",
        """  stage='readback';previous=device.getRenderTarget();device.setRenderTarget(target);reading=true;
  device.updateBegin();
  const rgba=new Uint8Array(SIZE*SIZE*4);device.readPixels(0,0,SIZE,SIZE,rgba);
  device.updateEnd();reading=false;
  device.setRenderTarget(previous===target?null:previous);device.updateBegin();device.updateEnd();
""",
        """  stage='readback';const rgba=new Uint8Array(SIZE*SIZE*4);
  if(device.isWebGPU){
   // The helper disables this temporary camera and unbinds its target before
   // yielding. Keep every owned object alive until the real read settles.
   await readWebgpuPortrait({device,color,target,camera,data:rgba,size:SIZE});
  }else{
   previous=device.getRenderTarget();device.setRenderTarget(target);reading=true;
   device.updateBegin();device.readPixels(0,0,SIZE,SIZE,rgba);
   device.updateEnd();reading=false;
   device.setRenderTarget(previous===target?null:previous);device.updateBegin();device.updateEnd();
  }
""", changes)
    source = replace_once(source, path, "propagate-gpu-read-errors",
        " }catch(e){report(stage,e);return null;}\n",
        " }catch(e){report(stage,e);if(device.isWebGPU)throw e;return null;}\n", changes)
    source = replace_once(source, path, "backend-safe-target-cleanup",
        "  try{if(target&&device.getRenderTarget()===target){device.setRenderTarget(previous===target?null:previous);device.updateBegin();device.updateEnd();}}catch{}\n",
        "  try{if(target&&device.getRenderTarget()===target){device.setRenderTarget(previous===target?null:previous);if(!device.isWebGPU){device.updateBegin();device.updateEnd();}}}catch{}\n", changes)
    source = replace_once(source, path, "release-after-owned-resource-cleanup",
        "  try{target?.destroy();}catch{}try{color?.destroy();}catch{}\n",
        "  try{target?.destroy();}catch{}try{color?.destroy();}catch{}\n"
        "  releasePortrait();\n", changes)
    return source


def stage_preview(source, changes):
    path = "src/cas-studio-preview.mjs"
    source = prepend_runtime_import(source, path, ["graphicsLost"], changes)
    source = replace_once(source, path, "backend-neutral-preview-device-health",
        "deviceAlive:!app.graphicsDevice.gl?.isContextLost?.()",
        "deviceAlive:!graphicsLost(app.graphicsDevice)", changes)
    source = replace_once(source, path, "portrait-post-await-owner-barrier",
        """  portrait(){
   if(!active||liveDraft||state.pending||state.error||reactions.state().busy||runtime.locomotionTrace(active.handle.id)?.mode!==A5_MOTION_CLIPS.idle||lastRender?.recipeKey!==active.recipeKey)return null;
   const head=runtime.headPosition(active.handle.id)?.position;if(!head)return null;
   return captureCasPortraitCanvas({pc,app,subject:active.node,head,yaw:0,document:doc});
  },
""",
        """  async portrait(){
   if(disposed||scope.signal.aborted||graphicsLost(app.graphicsDevice)||!active||liveDraft||state.pending||state.error||reactions.state().busy||runtime.locomotionTrace(active.handle.id)?.mode!==A5_MOTION_CLIPS.idle||lastRender?.recipeKey!==active.recipeKey)return null;
   const captured=active,recipeKey=captured.recipeKey;
   const head=runtime.headPosition(captured.handle.id)?.position;if(!head)return null;
   const portrait=await captureCasPortraitCanvas({pc,app,subject:captured.node,head,yaw:0,document:doc});
   scope.assertLive();
   if(disposed||active!==captured||captured.recipeKey!==recipeKey||liveDraft||state.pending||state.error||graphicsLost(app.graphicsDevice))throw Error('Stale studio portrait');
   return portrait;
  },
""", changes)
    return source


def stage_host(source, changes):
    path = "src/cas-studio-host.mjs"
    source = prepend_runtime_import(
        source, path, ["graphicsLost", "portraitBusy", "watchGraphicsContext"], changes
    )
    source = replace_once(source, path, "guard-device-and-existing-world-capture",
        "  if(current||!mayOpen()||app.graphicsDevice.gl?.isContextLost?.())return false;\n",
        "  if(current||!mayOpen()||graphicsLost(app.graphicsDevice)||portraitBusy(app))return false;\n", changes)
    source = replace_once(source, path, "tracked-read-only-portrait-hook",
        "  async function submit(payload){\n",
        """  async function qaPortrait(){
   if(closing||working||!lease||!preview||lease.state().phase!=='ready'||graphicsLost(app.graphicsDevice))return null;
   working=true;refresh();
   try{
    return await lease.run(async sc=>{
     const portrait=await preview.portrait();sc.assertLive();
     if(current!==s||closing||graphicsLost(app.graphicsDevice))throw Error('Stale studio portrait');
     return portrait;
    });
   }finally{working=false;refresh()}
  }
  s.portrait=qaPortrait;
  async function submit(payload){
""", changes)
    # This anchor is deliberately longer than the added QA callback above.
    source = replace_once(source, path, "creation-device-barrier-after-readback",
        "     const portrait=await preview.portrait();sc.assertLive();\n"
        "     if(!mayOpen())return {ok:false,writeState:'blocked',reason:'storage-or-modal-locked'};\n",
        "     const portrait=await preview.portrait();sc.assertLive();\n"
        "     if(graphicsLost(app.graphicsDevice))throw Error('Graphics device lost during Studio portrait');\n"
        "     if(!mayOpen())return {ok:false,writeState:'blocked',reason:'storage-or-modal-locked'};\n", changes)
    source = replace_once(source, path, "owned-backend-context-listeners",
        "     sc.rollback('host-listeners',()=>{canvas.removeEventListener('webglcontextlost',onLost);doc.defaultView.removeEventListener('pagehide',onPageHide)});\n"
        "     canvas.addEventListener('webglcontextlost',onLost);doc.defaultView.addEventListener('pagehide',onPageHide);\n",
        "     let stopGraphicsContext=()=>{};\n"
        "     sc.rollback('host-listeners',()=>{stopGraphicsContext();doc.defaultView.removeEventListener('pagehide',onPageHide)});\n"
        "     stopGraphicsContext=watchGraphicsContext({device:app.graphicsDevice,canvas,onLost});\n"
        "     doc.defaultView.addEventListener('pagehide',onPageHide);\n", changes)
    source = replace_once(source, path, "host-portrait-qa-export",
        " return Object.freeze({open,active:()=>!!current,state:",
        " return Object.freeze({open,portrait:()=>current?.portrait?.()??Promise.resolve(null),active:()=>!!current,state:", changes)
    source = replace_once(source, path, "backend-neutral-host-device-health",
        "contextLost:app.graphicsDevice.gl?.isContextLost?.()??null",
        "contextLost:graphicsLost(app.graphicsDevice)", changes)
    return source


def stage_game(source, changes):
    path = "src/game.js"
    source = prepend_runtime_import(source, path, ["watchGraphicsContext"], changes)
    source = replace_once(source, path, "viewport-engine-device-events",
        """  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault(); // Permit WebGL's context-restoration mechanism.
    viewportHealth.loseContext(performance.now());refreshViewportPanel();
  },false);
  canvas.addEventListener('webglcontextrestored',()=>{
    viewportHealth.restoreContext(performance.now());refreshViewportPanel();
  },false);
""",
        """  const gfx09StopGraphicsContext=watchGraphicsContext({
    device:app.graphicsDevice,canvas,
    onLost:()=>{viewportHealth.loseContext(performance.now());refreshViewportPanel();},
    onRestored:()=>{viewportHealth.restoreContext(performance.now());refreshViewportPanel();}
  });
  app.once('destroy',gfx09StopGraphicsContext);
""", changes)
    source = replace_once(source, path, "expose-tracked-studio-portrait-in-existing-qa",
        "window.__CASStudioQA=Object.freeze({state:studioHost.state,joints:studioHost.joints,trace:studioHost.trace,counts:()=>({worldFrames,worldUpdates})});",
        "window.__CASStudioQA=Object.freeze({state:studioHost.state,joints:studioHost.joints,trace:studioHost.trace,portrait:studioHost.portrait,counts:()=>({worldFrames,worldUpdates})});", changes)
    return source


def stage_html(source, changes):
    pattern = re.compile(r'(<script type="importmap">)(\s*)([\s\S]*?)(\s*)(</script>)')
    matches = list(pattern.finditer(source))
    if len(matches) != 1:
        fail("index.html: expected one importmap")
    match = matches[0]
    # JSON's existing last-key-wins semantics are preserved; the baseline
    # contains duplicate keys. Only the staged map is serialized again.
    importmap = json.loads(match.group(3))
    imports = importmap.get("imports")
    if not isinstance(imports, dict) or set(importmap) != {"imports"}:
        fail("index.html: unexpected importmap structure")
    if imports.get("playcanvas") != "./vendor/playcanvas.mjs?v=2.24.1-skin-93350c8b":
        fail("index.html: pinned engine import changed")
    for key, expected in {
        "./src/cas-studio-host.mjs": "./src/cas-studio-host.mjs?v=studio-safety3-morph1-face1",
        "./src/cas-studio-preview.mjs": "./src/cas-studio-preview.mjs?v=studio-recovery1-morph1-face1",
    }.items():
        if imports.get(key) != expected:
            fail("index.html: pinned CAS alias changed: " + key)
    imports["playcanvas"] = "/gfx09/adapter.mjs"
    bases = {urlsplit(key).path for key in CAS_ALIASES}
    for key, value in list(imports.items()):
        normalized = urljoin("/", key) if key.startswith(("./", "../", "/")) else key
        if urlsplit(normalized).path in bases:
            if normalized not in CAS_ALIASES:
                fail("index.html: unqualified CAS module alias: " + key)
            del imports[key]
    imports.update(CAS_ALIASES)
    replacement = '<script type="importmap">\n' + json.dumps(
        importmap, ensure_ascii=False, indent=2
    ) + '\n  </script>'
    source = replace_once(source, "index.html", "lab-importmap",
        match.group(0), replacement, changes)
    entry_pattern = re.compile(
        r'<script type="module" src="(\./src/game\.js(?:\?[^"]*)?)"></script>'
    )
    entries = list(entry_pattern.finditer(source))
    if len(entries) != 1:
        fail("index.html: expected one exact game entry")
    source = replace_once(source, "index.html", "lab-game-entry",
        entries[0].group(0),
        '<script type="module" src="/gfx09/game.js"></script>', changes)
    changes.append({
        "file": "index.html",
        "id": "same-origin-ci-only-alias-contract",
        "playcanvas": "/gfx09/adapter.mjs",
        "cas": CAS_ALIASES,
        "storageIsolation": "fresh CI browser contexts required; no save key changes",
    })
    return source


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("site", type=Path, help="already verified, unpacked Pages artifact")
    parser.add_argument("--manifest", type=Path,
        default=Path("artifacts/gfx-09/stage-manifest.json"))
    args = parser.parse_args()
    site = args.site.resolve(strict=True)
    script_path = Path(__file__).resolve(strict=True)
    author_root = script_path.parent.parent
    manifest_path = args.manifest.resolve()
    if not site.is_dir() or site == author_root or (site / ".git").exists():
        fail("Expected a separate unpacked site directory")
    if manifest_path == site or site in manifest_path.parents:
        fail("The stage manifest must be outside the served site")
    if manifest_path.exists() or (site / "gfx09").exists() or (site / "gfx09.html").exists():
        fail("Refusing to overwrite an existing stage or stage manifest")

    baseline = snapshot(site)
    for relative, expected in PINNED.items():
        if baseline.get(relative) != expected:
            fail("Pinned source mismatch: " + relative)
    changes = []
    outputs = {}
    functions = {
        "src/game.js": stage_game,
        "src/cas-portrait-capture.mjs": stage_portrait,
        "src/cas-studio-host.mjs": stage_host,
        "src/cas-studio-preview.mjs": stage_preview,
    }
    for relative, output in MODULE_OUTPUTS.items():
        raw = (site / relative).read_bytes()
        if digest_bytes(raw) != PINNED[relative]:
            fail("Source changed during staging: " + relative)
        transformed = functions[relative](raw.decode("utf-8"), changes)
        transformed = relocate_imports(transformed, relative, changes)
        outputs[output] = transformed.encode("utf-8")
    index = (site / "index.html").read_bytes()
    if digest_bytes(index) != PINNED["index.html"]:
        fail("index.html changed during staging")
    outputs["gfx09.html"] = stage_html(index.decode("utf-8"), changes).encode("utf-8")

    helpers = {}
    for name in ("runtime.mjs", "adapter.mjs"):
        relative = "experiments/gfx-09/" + name
        path = author_root / relative
        if path.is_symlink() or not path.is_file():
            fail("Missing regular authored helper: " + relative)
        raw = path.read_bytes()
        helpers[relative] = digest_bytes(raw)
        outputs["gfx09/" + name] = raw
    if any((site / relative).exists() for relative in outputs):
        fail("Refusing to overwrite an existing generated path")

    # All anchors, dependencies and outputs are prepared before the first write.
    (site / "gfx09").mkdir()
    for relative, raw in sorted(outputs.items()):
        with (site / relative).open("xb") as handle:
            handle.write(raw)

    after = snapshot(site)
    allowed = set(baseline) | set(outputs)
    if set(after) != allowed:
        fail("Site file set changed outside the declared additive stage")
    modified = [relative for relative, before in baseline.items()
                if after.get(relative) != before]
    if modified:
        fail("Production originals changed: " + ", ".join(modified))
    staged = {relative: digest_bytes(raw) for relative, raw in sorted(outputs.items())}
    if any(after.get(relative) != expected for relative, expected in staged.items()):
        fail("Generated stage differs from the prepared bytes")
    manifest = {
        "schema": "lifesim-gfx09-stage-v1",
        "baselineHead": BASELINE_HEAD,
        "baselineTree": BASELINE_TREE,
        "ciOnly": True,
        "productionDefaultChanged": False,
        "originalsUnchanged": True,
        "originalVerification": "all original paths, byte lengths and SHA256; exact additive file set",
        "baselineFiles": baseline,
        "stagedFiles": staged,
        "pinnedInputs": PINNED,
        "helperSources": helpers,
        "stagingScript": digest_file(script_path),
        "transformations": changes,
        "allowedAdditions": sorted(outputs),
        "runtimeContract": {
            "claimPortrait": "release callback, or null when WebGPU capture is busy; WebGL no-op",
            "readWebgpuPortrait": "disable camera/unbind before await; reject loss/native change/map errors",
            "watchGraphicsContext": "return listener disposer; WebGPU engine events, WebGL DOM events",
            "syntheticGraphicsContext": "CI-only application callbacks; never engine events or native loss/recovery",
            "qaPortrait": "Promise<HTMLCanvasElement|null>, tracked by Studio lease; no save commit",
        },
    }
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    with manifest_path.open("x", encoding="utf-8", newline="\n") as handle:
        json.dump(manifest, handle, ensure_ascii=False, indent=2)
        handle.write("\n")
    print(json.dumps({
        "status": "GFX09_STAGE_ADDITIVE",
        "baselineHead": BASELINE_HEAD,
        "originalFiles": len(baseline),
        "stagedFiles": len(staged),
        "originalsUnchanged": True,
        "manifest": manifest_path.as_posix(),
    }))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print("GFX09_STAGE_FAILED: " + str(error), file=sys.stderr)
        sys.exit(1)

