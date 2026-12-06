#!/usr/bin/env python3
"""Read-only official Kenney pack intake. No runtime edits or asset conversion.

Run only in the authorized PUBLIC diagnostic runner. Fetch a fresh official
page, parse its same-origin pack link, inventory the archive and inspect at
most two kitchen-base GLBs. It does not declare either model qualified.
Only small provenance/inventory/license reports are written under --out.
"""
import argparse
import hashlib
import html.parser
import io
import json
import pathlib
import re
import struct
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile

PAGE = "https://kenney.nl/assets/furniture-kit"
PACK_PREFIX = "/media/pages/assets/furniture-kit/"
PAGE_LIMIT = 2 * 1024 * 1024
ARCHIVE_LIMIT = 64 * 1024 * 1024
MEMBER_LIMIT = 8 * 1024 * 1024


def sha(data):
    return hashlib.sha256(data).hexdigest()


def allowed(url):
    p = urllib.parse.urlsplit(url)
    return p.scheme == "https" and p.hostname == "kenney.nl" and not p.username and not p.password and p.port in (None, 443)


class SameOriginRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not allowed(newurl):
            raise RuntimeError("Refused non-official redirect: " + newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch(url, limit, referer=None):
    if not allowed(url):
        raise RuntimeError("Only the official HTTPS Kenney origin is allowed")
    headers = {"User-Agent": "LifeSim-official-source-intake/1.0", "Accept": "*/*"}
    if referer:
        headers["Referer"] = referer
    opener = urllib.request.build_opener(SameOriginRedirect())
    request = urllib.request.Request(url, headers=headers)
    with opener.open(request, timeout=30) as response:
        final = response.geturl()
        if not allowed(final):
            raise RuntimeError("Unexpected final origin")
        body = response.read(limit + 1)
        if len(body) > limit:
            raise RuntimeError("Response exceeds bounded intake limit")
        return body, {"requestedUrl": url, "finalUrl": final, "status": response.status,
                      "contentType": response.headers.get("Content-Type"), "bytes": len(body), "sha256": sha(body)}


class PackLinks(html.parser.HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.urls = set()

    def handle_starttag(self, tag, attrs):
        for key, value in attrs:
            if not value or key not in ("href", "data-url", "data-download", "data-download-url", "data-href"):
                continue
            url = urllib.parse.urljoin(PAGE, value)
            p = urllib.parse.urlsplit(url)
            if allowed(url) and p.path.startswith(PACK_PREFIX) and p.path.lower().endswith(".zip"):
                self.urls.add(url)


def safe_member(info):
    p = pathlib.PurePosixPath(info.filename)
    if p.is_absolute() or ".." in p.parts or "\\" in info.filename:
        raise RuntimeError("Unsafe archive path")
    if info.flag_bits & 1:
        raise RuntimeError("Encrypted archive member")
    return str(p)


def inspect_glb(raw):
    if len(raw) < 20 or raw[:4] != b"glTF":
        raise RuntimeError("Invalid GLB header")
    version, length = struct.unpack_from("<II", raw, 4)
    if version != 2 or length != len(raw):
        raise RuntimeError("GLB version or declared length mismatch")
    chunk_length, kind = struct.unpack_from("<II", raw, 12)
    if kind != 0x4e4f534a or 20 + chunk_length > len(raw):
        raise RuntimeError("Invalid GLB JSON chunk")
    gltf = json.loads(raw[20:20 + chunk_length])
    accessors = gltf.get("accessors", [])
    primitives = [p for m in gltf.get("meshes", []) for p in m.get("primitives", [])]
    triangle_count = 0
    supported = True
    for primitive in primitives:
        if primitive.get("mode", 4) != 4:
            supported = False
            continue
        accessor = accessors[primitive["indices"]] if "indices" in primitive else accessors[primitive["attributes"]["POSITION"]]
        if accessor["count"] % 3:
            supported = False
        triangle_count += accessor["count"] // 3
    positions = [accessors[p["attributes"]["POSITION"]] for p in primitives if "POSITION" in p.get("attributes", {})]
    return {"bytes": len(raw), "sha256": sha(raw), "meshes": len(gltf.get("meshes", [])),
            "primitives": len(primitives), "materials": len(gltf.get("materials", [])),
            "images": gltf.get("images", []), "nodes": gltf.get("nodes", []), "scenes": gltf.get("scenes", []),
            "skins": len(gltf.get("skins", [])), "animations": len(gltf.get("animations", [])),
            "extensionsUsed": gltf.get("extensionsUsed", []), "extensionsRequired": gltf.get("extensionsRequired", []),
            "storedTriangleCount": triangle_count if supported else None,
            "positionAccessorBounds": [{"count": a.get("count"), "min": a.get("min"), "max": a.get("max")} for a in positions],
            "limits": ["Stored geometry count, not scene instancing or actual contact proof", "Accessor bounds are not independently measured triangle support", "No candidate ART or mobile runtime qualification"]}


def run(out):
    out.mkdir(parents=True, exist_ok=True)
    report = {"sourcePage": PAGE, "startedUtc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
              "status": "INCOMPLETE", "qualification": False}
    try:
        body, identity = fetch(PAGE, PAGE_LIMIT)
        report["page"] = identity
        parser = PackLinks()
        parser.feed(body.decode("utf-8", errors="strict"))
        links = sorted(parser.urls)
        report["officialArchiveLinks"] = links
        if len(links) != 1:
            raise RuntimeError("Expected exactly one current official furniture-kit ZIP link; stop for review, do not guess")
        archive, identity = fetch(links[0], ARCHIVE_LIMIT, referer=PAGE)
        report["archive"] = identity
        if not identity["finalUrl"].split("?", 1)[0].lower().endswith(".zip"):
            raise RuntimeError("ZIP request redirected to a page; no archive accepted")
        if not archive.startswith(b"PK"):
            raise RuntimeError("Official response is not a ZIP")
        z = zipfile.ZipFile(io.BytesIO(archive))
        infos = z.infolist()
        if len(infos) > 4096 or sum(i.file_size for i in infos) > 256 * 1024 * 1024:
            raise RuntimeError("Archive inventory exceeds intake bound")
        names = [safe_member(i) for i in infos]
        if len(names) != len(set(names)):
            raise RuntimeError("Duplicate archive paths")
        report["inventory"] = [{"path": i.filename, "bytes": i.file_size, "compressedBytes": i.compress_size, "crc32": f"{i.CRC:08x}"} for i in infos]
        licenses = []
        for info in infos:
            if info.is_dir() or info.file_size > 128 * 1024:
                continue
            if re.search(r"licen[cs]e", pathlib.PurePosixPath(info.filename).name, re.I):
                raw = z.read(info)
                text = raw.decode("utf-8-sig", errors="strict")
                licenses.append({"path": info.filename, "bytes": len(raw), "sha256": sha(raw), "text": text})
        report["licenses"] = licenses
        if not licenses or not any(re.search(r"CC0|Creative Commons Zero|publicdomain/zero/1\.0", x["text"], re.I) for x in licenses):
            raise RuntimeError("Exact archive CC0 evidence missing; stop before model intake")
        kitchen = [i for i in infos if not i.is_dir() and re.search(r"kitchen|counter", i.filename, re.I)]
        report["kitchenInventory"] = [i.filename for i in kitchen]
        bases = [i for i in kitchen if i.filename.lower().endswith(".glb")
                 and re.search(r"cabinet|counter", pathlib.PurePosixPath(i.filename).name, re.I)
                 and not re.search(r"upper|corner|sink|stove|oven|bar", pathlib.PurePosixPath(i.filename).name, re.I)]
        bases.sort(key=lambda i: ("drawer" not in i.filename.lower(), len(pathlib.PurePosixPath(i.filename).name), i.filename))
        report["eligibleFilenameCandidates"] = [i.filename for i in bases]
        report["modelHeaders"] = []
        for info in bases[:2]:
            if info.file_size > MEMBER_LIMIT:
                raise RuntimeError("Selected GLB exceeds bounded member intake")
            report["modelHeaders"].append({"path": info.filename, **inspect_glb(z.read(info))})
        report["status"] = "READ_ONLY_INTAKE_COMPLETE" if report["modelHeaders"] else "LICENSE_AND_INVENTORY_ONLY_NO_GLB_BASE_MATCH"
        report["next"] = "Select one actual plain kitchen base from inventory and inspect source previews plus full triangle geometry; filenames and header budget are not qualification."
    except Exception as error:
        report["status"] = "BLOCKED"
        report["error"] = {"type": type(error).__name__, "message": str(error)}
        raise
    finally:
        (out / "kenney-official-intake.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(json.dumps({"status": report["status"], "qualification": False, "report": str(out / "kenney-official-intake.json")}, ensure_ascii=False))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=pathlib.Path, required=True)
    args = parser.parse_args()
    run(args.out)
