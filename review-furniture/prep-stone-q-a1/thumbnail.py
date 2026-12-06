#!/usr/bin/env python3
"""One original 300x225 PlayCanvas/WebKit thumbnail from the approved Q-A1 GLB.

Imports the pinned final preview HTML and geometry reader. Only the canvas and
viewport dimensions change; camera, asset, materials and final lights are reused.
Run only in the isolated PUBLIC diagnostic job, never as local runtime replay.
"""
import argparse
import base64
import hashlib
import http.server
import importlib.metadata
import importlib.util
import io
import json
import os
from pathlib import Path
import sys
import threading
import time
from urllib.parse import urlsplit

ASSET_SHA = "6d5ea218a12e407cdc1ca0d272eb110db89d25a6313e10a86c330fa47b903e33"
PREVIEW_SHA = "2c654bacb580a6e239aaf98b1f7c789ec0b00b8b92fc3a588b63a054c88f0040"
PNG_NAME = "prep.stone.q-a1-6d5ea218.png"
RECEIPT_NAME = "thumbnail-receipt.json"
WIDTH, HEIGHT = 300, 225
IDENTITY = {"translation": [0, 0, 0], "rotationEulerDegrees": [0, 0, 0], "uniformScale": 1}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", type=Path, default=Path.cwd())
    parser.add_argument("--out", type=Path, default=Path("artifacts/b23-stone-thumbnail"))
    parser.add_argument("--timeout-seconds", type=int, default=120)
    args = parser.parse_args()
    require(30 <= args.timeout_seconds <= 180, "Browser budget must be 30..180 seconds")
    repo, out = args.repo.resolve(), args.out.resolve()
    require(not out.exists() or not any(out.iterdir()), "Use a fresh output directory")
    source_dir = Path(__file__).resolve().parent
    preview_file = source_dir / "preview.py"
    preview_bytes = preview_file.read_bytes()
    require(sha(preview_bytes) == PREVIEW_SHA, "Final review preview bytes changed")
    sys.dont_write_bytecode = True
    spec = importlib.util.spec_from_file_location("b23_pinned_final_preview", preview_file)
    preview = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(preview)
    require(preview.ENGINE_VERSION == "2.24.1" and preview.PLAYWRIGHT_VERSION == "1.57.0", "Unexpected pinned renderer")
    asset = (source_dir / "prep.stone.q-a1.glb").read_bytes()
    require(len(asset) == 21392 and sha(asset) == ASSET_SHA, "Approved Q-A1 GLB bytes changed")
    source = preview.glb_receipt(asset)
    declared = source["declaredScene"]
    require((declared["primitiveInstances"], declared["vertices"], declared["triangles"]) == (5, 608, 408), "Unexpected source scene geometry")
    package = json.loads((repo / "package.json").read_text())
    require(package["devDependencies"]["playcanvas"] == "2.24.1", "Repository engine pin changed")
    engine_path = repo / "vendor/playcanvas.mjs"
    if not engine_path.is_file():
        engine_path = repo / "node_modules/playcanvas/build/playcanvas.mjs"
    engine = engine_path.read_bytes()
    engine_url = "/__pinned_playcanvas.mjs"
    require(importlib.metadata.version("playwright") == "1.57.0", "Use Playwright 1.57.0")
    require(importlib.metadata.version("Pillow") == "11.3.0", "Use Pillow 11.3.0 for read-only PNG checks")
    from playwright.sync_api import sync_playwright
    from PIL import Image

    html = preview.HTML
    edits = (
        ("width:960px;height:960px", "width:300px;height:225px", 2),
        ('<canvas id="canvas" width="960" height="960">', '<canvas id="canvas" width="300" height="225">', 1),
        ("app.setCanvasFillMode(pc.FILLMODE_NONE,960,960);app.setCanvasResolution(pc.RESOLUTION_FIXED,960,960);",
         "app.setCanvasFillMode(pc.FILLMODE_NONE,300,225);app.setCanvasResolution(pc.RESOLUTION_FIXED,300,225);", 1),
    )
    for before, after, count in edits:
        require(html.count(before) == count, "Pinned dimension patch no longer matches")
        html = html.replace(before, after)
    config = {"engineVersion": "2.24.1", "assetUrl": "/__thumbnail_asset.glb?sha=" + ASSET_SHA,
              "asset": source, "transform": IDENTITY, "views": ["three-quarter"], "modes": ["cabinet"], "recipe": None}
    html = html.replace("__ENGINE_URL__", engine_url).replace("__CONFIG__", json.dumps(config).replace("<", "\\u003c")).encode()
    routes = {"/__thumbnail.html": ("text/html; charset=utf-8", html),
              "/__thumbnail_asset.glb": ("model/gltf-binary", asset),
              engine_url: ("application/javascript; charset=utf-8", engine)}

    class Handler(http.server.BaseHTTPRequestHandler):
        def log_message(self, *_):
            pass

        def do_GET(self):
            response = routes.get(urlsplit(self.path).path)
            if response is None:
                self.send_error(404)
                return
            kind, data = response
            self.send_response(200)
            self.send_header("Content-Type", kind)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(data)

    out.mkdir(parents=True, exist_ok=True)
    receipt = {"schema": "lifesim.prep-stone-thumbnail.v1", "status": "RUNNING", "width": WIDTH, "height": HEIGHT,
               "mode": "cabinet", "view": "three-quarter", "source": source,
               "previewScriptSha256": PREVIEW_SHA, "thumbnailScriptSha256": sha(Path(__file__).read_bytes()),
               "pinnedHtmlSha256": sha(preview.HTML.encode()), "servedHtmlSha256": sha(html),
               "htmlChanges": "Only CSS, canvas attributes, and PlayCanvas canvas dimensions changed to 300x225; normal configuration placeholders filled",
               "engine": {"version": "2.24.1", "bytes": len(engine), "sha256": sha(engine)},
               "ci": {"sha": os.environ.get("GITHUB_SHA"), "runId": os.environ.get("GITHUB_RUN_ID"), "attempt": os.environ.get("GITHUB_RUN_ATTEMPT")},
               "image": None, "errors": [],
               "limits": ["Original native-size canvas PNG; no resize, crop, retouch or image reconstruction.",
                          "Cabinet-only production thumbnail, not a gameplay or physical iPhone test."]}
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    deadline = time.monotonic() + args.timeout_seconds

    def remaining():
        milliseconds = int((deadline - time.monotonic()) * 1000)
        require(milliseconds > 0, "Bounded thumbnail timeout")
        return min(milliseconds, 60000)

    try:
        with sync_playwright() as playwright:
            browser = playwright.webkit.launch(timeout=min(30000, remaining()))
            receipt["browser"] = {"engine": "WebKit", "version": browser.version, "playwright": "1.57.0"}
            try:
                context = browser.new_context(viewport={"width": WIDTH, "height": HEIGHT}, device_scale_factor=1)
                errors, failed = [], []
                page = context.new_page()
                page.on("pageerror", lambda e: errors.append(str(e)))
                page.on("requestfailed", lambda r: failed.append({"url": r.url, "failure": r.failure}))

                def local_only(route):
                    url = urlsplit(route.request.url)
                    if url.scheme in ("data", "blob") or url.scheme == "http" and url.hostname == "127.0.0.1" and url.port == server.server_port:
                        route.continue_()
                    else:
                        errors.append("External request blocked: " + route.request.url)
                        route.abort()

                page.route("**/*", local_only)
                page.goto(f"http://127.0.0.1:{server.server_port}/__thumbnail.html?mode=cabinet&view=three-quarter", timeout=remaining())
                page.wait_for_function("window.__previewResult||window.__previewError", timeout=remaining())
                require(not page.evaluate("window.__previewError"), str(page.evaluate("window.__previewError")))
                captured = page.evaluate("window.__previewResult")
                require(not errors and not failed, "Browser errors: " + json.dumps([errors, failed]))
                dimensions = page.evaluate("({width:document.getElementById('canvas').width,height:document.getElementById('canvas').height,viewport:[innerWidth,innerHeight],devicePixelRatio})")
                require(dimensions == {"width": WIDTH, "height": HEIGHT, "viewport": [WIDTH, HEIGHT], "devicePixelRatio": 1}, "Framebuffer/viewport is not native 300x225")
                require(captured["mode"] == "cabinet" and captured["view"] == "three-quarter" and captured["props"] is None, "Wrong thumbnail scene")
                require(captured["assetSha256"] == ASSET_SHA and captured["assetBytes"] == len(asset), "Rendered another GLB")
                require(captured["outerTransform"] == IDENTITY, "Qualified identity frame changed")
                for key in ("sourceScene", "cabinetScene", "scene"):
                    scene = captured[key]
                    require((scene["meshInstances"], scene["vertices"], scene["triangles"], scene["materials"]) == (5, 608, 408, 3), "Imported scene count changed")
                require(captured["camera"]["projection"] == "perspective" and captured["camera"]["fov"] == 35, "Approved perspective changed")
                render = captured["render"]
                require(render["freshApplication"] and render["cameraConfiguredBeforeStart"] and render["completedFrameEnds"] == 6 and render["completedRenders"] >= 6, "Missing six completed normal frames")
                require(render["autoRenderAtCapture"] is False, "Capture was not held after normal frames")
                lighting = render["lighting"]
                require(lighting["ambient"] == [.4, .4, .4], "Approved ambient light changed")
                require([(light["name"], light["intensity"]) for light in lighting["directional"]] == [("Key", 1.0), ("Fill", .5)], "Approved directional lights changed")
                png = base64.b64decode(captured.pop("pngDataUrl").removeprefix("data:image/png;base64,"), validate=True)
                require(png.startswith(b"\x89PNG\r\n\x1a\n") and 1000 < len(png) < 500000, "Invalid/unbounded thumbnail PNG")
                with Image.open(io.BytesIO(png)) as image:
                    require(image.format == "PNG" and image.size == (WIDTH, HEIGHT), "Wrong original PNG dimensions")
                    rgba = image.convert("RGBA").tobytes()  # Read-only; no save/re-encode operation.
                visible = sum(alpha > 16 for alpha in rgba[3::4])
                require(WIDTH * HEIGHT * .005 < visible < WIDTH * HEIGHT * .98, "Missing geometry or framing margin")
                (out / PNG_NAME).write_bytes(png)  # Exact original canvas.toDataURL bytes.
                receipt["image"] = {"file": PNG_NAME, "bytes": len(png), "sha256": sha(png),
                                    "pixelSha256": sha(rgba), "visiblePixels": visible, "dimensions": dimensions, **captured}
                receipt["status"] = "CAPTURED"
                context.close()
            finally:
                browser.close()
    except Exception as error:
        receipt["status"] = "FAILED"
        receipt["errors"].append(str(error))
        raise
    finally:
        server.shutdown()
        server.server_close()
        (out / RECEIPT_NAME).write_text(json.dumps(receipt, ensure_ascii=False, indent=2) + "\n")
    print("B23_THUMBNAIL", json.dumps({"status": receipt["status"], "image": {k: receipt["image"][k] for k in ("file", "bytes", "sha256", "pixelSha256")}, "ci": receipt["ci"]}), flush=True)


if __name__ == "__main__":
    main()
