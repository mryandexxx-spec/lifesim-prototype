#!/usr/bin/env python3
"""Add the explicit GFX-09 owner laboratory to the actual Pages assembly.

Production files remain byte-identical. Executable text is copied under gfx09/
so modules, workers and the legacy editor keep relative URLs inside that scope.
The narrow service worker forwards only an exact build-generated asset allowlist;
it never opens CacheStorage and verifies forwarded bytes using fetch integrity.
Run by GitHub CI/Pages. This script does not execute the game or seed a save.
"""

import argparse
import base64
import hashlib
import importlib.util
import json
import re
import subprocess
import sys
from pathlib import Path


ENGINE = {"sha256": "93350c8b02595872b6efc975185ceb4544e890122a2169b5f423fe51b9c80994", "bytes": 4366755}
CODE_SUFFIXES = {".js", ".mjs", ".css"}
HTML_ENTRIES = {"index.html", "a5-preview/editor.html"}
AUTHORED = ("bootstrap.mjs", "adapter.mjs", "runtime.mjs", "storage.mjs", "navigation.mjs", "lab.css")
UPDATE_FILES = {"index.html", "bootstrap.mjs", "build.mjs", "styles.css", "lab.css", "favicon.svg"}
EXCLUDED = {"sw.js", "manifest.webmanifest", ".nojekyll"}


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
        "file": path, "id": label, "count": 1,
        "oldAnchorSha256": digest_bytes(old.encode("utf-8"))["sha256"],
        "newAnchorSha256": digest_bytes(new.encode("utf-8"))["sha256"],
    })
    return source.replace(old, new, 1)


def prepend_runtime_import(source, path, names, changes):
    line = "import {" + ",".join(names) + "} from '../runtime.mjs';\n"
    if line in source:
        fail(path + ": unexpected pre-existing lab runtime import")
    changes.append({"file": path, "id": "staged-runtime-import", "exports": names})
    return line + source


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



def owner_game(source, changes):
    source = stage_game(source, changes)
    path = "src/game.js"
    source = "import {bindLabNavigation} from '../navigation.mjs';\n" + source
    anchor = """$('save-btn').addEventListener('click', () => {
  if(save())setViewOpen(false,{restoreFocus:true});
});
"""
    source = replace_once(source, path, "save-fenced-lab-navigation", anchor,
        anchor + "bindLabNavigation(url=>{if(!save(true))return false;retireOwnerReadForReload();location.assign(url);return true;},()=>bootReadyToSave);\n",
        changes)
    source = replace_once(source, path, "mandatory-lab-controller-barrier",
        """  // Cache registration can return false: plain HTTP requests remain valid.
  const cacheReady=await Promise.race([
    registerModelCache().then(Boolean).catch(()=>false),
    new Promise(resolve=>setTimeout(()=>resolve(false),3500))
  ]);
""",
        """  // Laboratory modules and resources require their own controlling worker.
  const cacheReady=await registerModelCache();
  if(!cacheReady)throw new Error('Laboratory isolation controller unavailable');
""", changes)
    source = replace_once(source, path, "laboratory-canvas-fits-below-own-toolbar",
        "  app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);\n",
        "  const gfx09Shell=canvas.parentElement;\n"
        "  const gfx09Resize=()=>app.resizeCanvas(gfx09Shell.clientWidth,gfx09Shell.clientHeight);\n"
        "  app.setCanvasFillMode(pc.FILLMODE_NONE,gfx09Shell.clientWidth,gfx09Shell.clientHeight);\n",
        changes)
    source = replace_once(source, path, "owned-shell-resize-observer",
        "  window.addEventListener('resize', () => app.resizeCanvas());\n",
        "  window.addEventListener('resize',gfx09Resize);\n"
        "  const gfx09ResizeObserver=typeof ResizeObserver==='function'?new ResizeObserver(gfx09Resize):null;\n"
        "  gfx09ResizeObserver?.observe(gfx09Shell);\n"
        "  app.once('destroy',()=>{window.removeEventListener('resize',gfx09Resize);gfx09ResizeObserver?.disconnect();});\n",
        changes)
    for old, new, label in (
        ("Ожидаем первый кадр WebGL", "Ожидаем первый 3D-кадр", "backend-neutral-loading"),
        ("Safari потерял WebGL-контекст. Игра не будет перезагружена без вашего согласия.",
         "Графическое устройство потеряло контекст. Игра не будет перезагружена без вашего согласия.",
         "backend-neutral-loss-message"),
        ("Нет готового кадра WebGL. Сохранение не изменено. Попробуй снова.",
         "Нет готового 3D-кадра. Сохранение не изменено. Попробуй снова.",
         "backend-neutral-frame-failure"),
    ):
        source = replace_once(source, path, label, old, new, changes)
    return source


def stage_html(source, shell, changes):
    path = "index.html"
    pattern = re.compile(r'(<script type="importmap">)(\s*)([\s\S]*?)(\s*)(</script>)')
    matches = list(pattern.finditer(source))
    if len(matches) != 1:
        fail("index.html: expected one importmap")
    match = matches[0]
    importmap = json.loads(match.group(3))
    imports = importmap.get("imports")
    if not isinstance(imports, dict) or set(importmap) != {"imports"}:
        fail("index.html: unexpected importmap")
    if imports.get("playcanvas") != "./vendor/playcanvas.mjs?v=2.24.1-skin-93350c8b":
        fail("index.html: pinned engine import changed")
    for key, value in imports.items():
        if isinstance(value, str) and value.startswith(("/", "http:", "https:")):
            fail("index.html: import escaped scoped relative layout: " + key)
    imports["playcanvas"] = "./adapter.mjs"
    replacement = '<script type="importmap">\n' + json.dumps(
        importmap, ensure_ascii=False, indent=2
    ) + '\n  </script>'
    source = replace_once(source, path, "lab-importmap", match.group(0), replacement, changes)
    entries = list(re.finditer(r'<script type="module" src="\./src/game\.js(?:\?[^"]*)?"></script>', source))
    if len(entries) != 1:
        fail("index.html: expected one exact game entry")
    source = replace_once(source, path, "controller-gated-game-entry",
        entries[0].group(0), '<script type="module" src="./bootstrap.mjs"></script>', changes)
    source = replace_once(source, path, "laboratory-title",
        "<title>Блин’С — симулятор жизни</title>",
        "<title>Блин’С · Лаборатория WebGPU</title>", changes)
    source = replace_once(source, path, "browser-lab-no-production-manifest",
        '  <link rel="manifest" href="./manifest.webmanifest" />\n', "", changes)
    for old in (
        '  <meta name="apple-mobile-web-app-capable" content="yes" />\n',
        '  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />\n',
    ):
        source = replace_once(source, path, "browser-lab-no-standalone-claim", old, "", changes)
    source = replace_once(source, path, "laboratory-style", "</head>",
        '  <link rel="stylesheet" href="./lab.css" />\n</head>', changes)
    source = replace_once(source, path, "laboratory-controls", "<body>", "<body>\n" + shell, changes)
    return source


MODEL_CACHE = """// Owner lab only: bootstrap already acquired this exact narrow controller.
// Never register, unregister, or alter the production model-cache worker.
export async function registerModelCache(serviceWorker=globalThis.navigator?.serviceWorker){
  const expected=new URL('../sw.js',import.meta.url).href;
  return serviceWorker?.controller?.scriptURL===expected&&serviceWorker.controller.state==='activated';
}
"""


def integrity(meta):
    return "sha256-" + base64.b64encode(bytes.fromhex(meta["sha256"])).decode("ascii")


def load_storage_stage(author_root):
    spec = importlib.util.spec_from_file_location(
        "gfx09_storage_stage", author_root / "scripts/gfx-09-storage-stage.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("site", type=Path)
    parser.add_argument("--manifest", type=Path,
        default=Path("artifacts/gfx-09-publish/stage-manifest.json"))
    args = parser.parse_args()
    site = args.site.resolve(strict=True)
    author_root = Path(__file__).resolve().parents[1]
    helper_root = author_root / "experiments/gfx-09"
    manifest_path = args.manifest.resolve()
    if not site.is_dir() or site == author_root or (site / ".git").exists():
        fail("Expected the separate actual Pages assembly")
    if manifest_path == site or site in manifest_path.parents:
        fail("Stage evidence must remain outside the served site")
    if (site / "gfx09").exists() or manifest_path.exists():
        fail("Refusing to overwrite an existing laboratory stage/evidence")
    baseline = snapshot(site)
    if baseline.get("vendor/playcanvas.mjs") != ENGINE:
        fail("The admitted PlayCanvas bytes changed")
    if not HTML_ENTRIES <= set(baseline):
        fail("The actual ordinary/editor entry is missing")
    if not UPDATE_FILES - {"bootstrap.mjs", "build.mjs", "lab.css"} <= set(baseline):
        fail("Required bootstrap document/style/icon is missing")

    # Mirror executable text physically so every dynamic import, import.meta,
    # worker and iframe stays beneath the laboratory scope without URL rewriting.
    files = {}
    virtual = {}
    excluded = []
    for relative, meta in sorted(baseline.items()):
        path = Path(relative)
        if relative in EXCLUDED or path.suffix in {".html", ".webmanifest"} and relative not in HTML_ENTRIES:
            excluded.append(relative)
            continue
        physical = path.suffix in CODE_SUFFIXES or relative in HTML_ENTRIES or relative == "favicon.svg"
        if physical:
            files[relative] = (site / relative).read_bytes()
            if digest_bytes(files[relative]) != meta:
                fail("Source changed during staging: " + relative)
        else:
            virtual[relative] = {"root": True, **meta, "integrity": integrity(meta)}
    changes = []
    transforms = {
        "src/game.js": owner_game,
        "src/cas-portrait-capture.mjs": stage_portrait,
        "src/cas-studio-host.mjs": stage_host,
        "src/cas-studio-preview.mjs": stage_preview,
    }
    for relative, transform in transforms.items():
        if relative not in files:
            fail("Missing GPU adaptation input: " + relative)
        files[relative] = transform(files[relative].decode("utf-8"), changes).encode("utf-8")
    files["src/model-cache.js"] = MODEL_CACHE.encode("utf-8")
    changes.append({"file": "src/model-cache.js", "id": "narrow-controller-check-no-registration"})
    files["styles.css"] = replace_once(files["styles.css"].decode("utf-8"), "styles.css",
        "laboratory-system-font-no-external-fetch",
        "@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&display=swap');\n",
        "", changes).encode("utf-8")
    load_storage_stage(author_root).stage_storage(files, changes)

    helpers = {}
    for name in AUTHORED:
        path = helper_root / name
        if path.is_symlink() or not path.is_file() or name in files:
            fail("Missing/nonregular/colliding helper: " + name)
        files[name] = path.read_bytes()
        helpers["experiments/gfx-09/" + name] = digest_bytes(files[name])
    shell_path = helper_root / "lab-shell.html"
    if shell_path.is_symlink() or not shell_path.is_file():
        fail("Missing regular lab UI fragment")
    shell = shell_path.read_text(encoding="utf-8")
    helpers["experiments/gfx-09/lab-shell.html"] = digest_file(shell_path)
    files["index.html"] = stage_html(files["index.html"].decode("utf-8"), shell, changes).encode("utf-8")
    sw_path = helper_root / "sw.js"
    if sw_path.is_symlink() or not sw_path.is_file():
        fail("Missing regular lab worker template")
    worker_template = sw_path.read_text(encoding="utf-8")
    helpers["experiments/gfx-09/sw.js"] = digest_file(sw_path)

    physical = {relative: digest_bytes(raw) for relative, raw in sorted(files.items())}
    identity = {
        "schema": "lifesim-gfx09-publish-build-v1",
        "physical": physical, "virtual": virtual,
        "workerTemplate": helpers["experiments/gfx-09/sw.js"],
        "stagingScript": digest_file(Path(__file__)),
        "storageStagingScript": digest_file(author_root / "scripts/gfx-09-storage-stage.py"),
    }
    build = hashlib.sha256(json.dumps(identity, sort_keys=True, separators=(",", ":")).encode("utf-8")).hexdigest()
    files["build.mjs"] = ("export const GFX09_BUILD=" + json.dumps(build) + ";\n").encode("utf-8")
    resources = dict(virtual)
    for relative, raw in sorted(files.items()):
        meta = digest_bytes(raw)
        resources[relative] = {"root": False, **meta, "integrity": integrity(meta)}
    for token, value in (
        ("__GFX09_BUILD_JSON__", json.dumps(build)),
        ("__GFX09_RESOURCES_JSON__", json.dumps(resources, ensure_ascii=False, sort_keys=True, separators=(",", ":"))),
        ("__GFX09_UPDATE_FILES_JSON__", json.dumps(sorted(UPDATE_FILES))),
    ):
        if worker_template.count(token) != 1:
            fail("Worker template placeholder changed: " + token)
        worker_template = worker_template.replace(token, value, 1)
    if "__GFX09_" in worker_template:
        fail("Unresolved worker template placeholder")
    files["sw.js"] = worker_template.encode("utf-8")

    # No production path is written. Do not copy the full media package, create
    # symlinks, or seed any save. Every output is prepared before the first write.
    (site / "gfx09").mkdir()
    for relative, raw in sorted(files.items()):
        path = site / "gfx09" / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("xb") as handle:
            handle.write(raw)
    after = snapshot(site)
    allowed = set(baseline) | {"gfx09/" + name for name in files}
    if set(after) != allowed:
        fail("Files changed outside the additive laboratory stage")
    if any(after.get(name) != meta for name, meta in baseline.items()):
        fail("Production originals changed")
    staged = {name: digest_bytes(raw) for name, raw in sorted(files.items())}
    if any(after.get("gfx09/" + name) != meta for name, meta in staged.items()):
        fail("Laboratory output differs from prepared bytes")
    git = lambda *args: subprocess.check_output(["git", *args], cwd=author_root, text=True).strip()
    report = {
        "schema": "lifesim-gfx09-publish-v1",
        "sourceHead": git("rev-parse", "HEAD"),
        "sourceTree": git("rev-parse", "HEAD^{tree}"),
        "buildId": build, "entry": "gfx09/", "ciOnly": False,
        "productionDefaultChanged": False, "originalsUnchanged": True,
        "seededSave": False, "physicalAcceptance": False,
        "baselineFiles": baseline, "stagedFiles": {"gfx09/" + name: meta for name, meta in staged.items()},
        "virtualFiles": virtual, "excludedEntries": excluded,
        "helperSources": helpers, "transformations": changes,
        "identity": identity,
        "workerContract": {
            "scope": "gfx09/", "cacheStorage": "never opened, written, or deleted",
            "rootRegistration": "never registered, unregistered, or updated",
            "assets": "exact generated allowlist, network fetch integrity, fresh Response",
            "updateFiles": sorted(UPDATE_FILES),
            "bootstrap": "exact current build handshake required before game import",
        },
    }
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    with manifest_path.open("x", encoding="utf-8", newline="\n") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
        handle.write("\n")
    print(json.dumps({
        "status": "GFX09_OWNER_LAB_ADDITIVE",
        "build": build, "originalFiles": len(baseline),
        "physicalFiles": len(files), "virtualFiles": len(virtual),
        "additionalBytes": sum(len(raw) for raw in files.values()),
        "originalsUnchanged": True, "manifest": manifest_path.as_posix(),
    }))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print("GFX09_PUBLISH_STAGE_FAILED: " + str(error), file=sys.stderr)
        sys.exit(1)
