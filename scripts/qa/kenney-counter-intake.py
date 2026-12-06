#!/usr/bin/env python3
"""Read-only official Kenney pack intake. No runtime edits or asset conversion.

Run only in the authorized PUBLIC diagnostic runner. Fetch a fresh official
page, parse its same-origin pack link, inventory the archive and inspect at
most two kitchen-base GLBs. It does not declare either model qualified.
Writes only provenance/inventory/license reports, never a source archive
or model. The recorded page discovery evidence is bounded public HTML data.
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
SCRIPT_LIMIT = 512 * 1024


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
        self.tags = []
        self.literals = []
        self.scripts = []
        self.current_script = None

    def add_link(self, value):
        url = urllib.parse.urljoin(PAGE, value)
        p = urllib.parse.urlsplit(url)
        if allowed(url) and p.path.startswith(PACK_PREFIX) and p.path.lower().endswith(".zip") and not p.fragment:
            self.urls.add(url)

    def handle_starttag(self, tag, attrs):
        if tag.lower() == "script":
            if len(self.scripts) >= 32:
                raise RuntimeError("Official page script references exceed bound")
            src = dict(attrs).get("src")
            if src and len(src) > 2048:
                raise RuntimeError("Official script URL exceeds bound")
            self.current_script = {"line": self.getpos()[0], "src": src, "text": ""}
            self.scripts.append(self.current_script)
        related = [(key, value) for key, value in attrs if value and re.search(r"download|\.zip", key + " " + value, re.I)]
        if related:
            if len(self.tags) >= 64 or any(len(value) > 2048 for _, value in related):
                raise RuntimeError("Official page download-attribute evidence exceeds bound")
            self.tags.append({"tag": tag, "line": self.getpos()[0], "attributes": related})
        for key, value in attrs:
            if not value or key not in ("href", "data-url", "data-download", "data-download-url", "data-href", "data-direct"):
                continue
            self.add_link(value)

    def handle_data(self, data):
        if self.current_script is not None:
            self.current_script["text"] += data
            if len(self.current_script["text"]) > SCRIPT_LIMIT:
                raise RuntimeError("Official inline script exceeds bound")

    def handle_endtag(self, tag):
        if tag.lower() == "script":
            self.current_script = None

    def scan_literals(self, document):
        # Literal strings only. No script evaluation, concatenation or escape decoding.
        pattern = r'''(["'])((?:https://kenney\.nl)?/[^"'\\\s<>]{1,2048}\.zip(?:\?[^"'\\\s<>]{0,256})?)\1'''
        for match in re.finditer(pattern, document, flags=re.I):
            value = match.group(2)
            if len(self.literals) >= 64:
                raise RuntimeError("Official page ZIP-literal evidence exceeds bound")
            self.literals.append({"line": document.count("\n", 0, match.start()) + 1, "literal": value})
            self.add_link(value)


def download_source_evidence(source):
    """Record static literal source windows; do not evaluate or request endpoints."""
    pattern = r"initiateDownload|data-download-id|inline-download|download(?:Id|ID|Url|URL|Token|Endpoint)|(?:request|start|complete)Download"
    windows = []
    for match in re.finditer(pattern, source):
        start, end = max(0, match.start() - 256), min(len(source), match.end() + 4096)
        if windows and start <= windows[-1][1]:
            windows[-1][1] = max(windows[-1][1], end)
        else:
            windows.append([start, end])
        if len(windows) > 8:
            raise RuntimeError("Download-function source windows exceed bound")
    if sum(end - start for start, end in windows) > 24576:
        raise RuntimeError("Download-function source evidence exceeds 24 KiB bound")
    snippets = [{"startLine": source.count("\n", 0, start) + 1, "startOffset": start,
                 "endOffset": end, "text": source[start:end]} for start, end in windows]
    literals = []
    for snippet in snippets:
        for match in re.finditer(r'''(["'])([^"'\\\r\n]{1,2048})\1''', snippet["text"]):
            literal = match.group(2)
            if re.search(r"download|\.zip|captcha|challenge|verif|authorization", literal, re.I):
                if literal not in literals:
                    literals.append(literal)
    if len(literals) > 64:
        raise RuntimeError("Download-contract literals exceed bound")
    evidence = "\n".join(s["text"] for s in snippets)
    challenge = sorted(set(m.group(0) for m in re.finditer(
        r"turnstile|grecaptcha|hcaptcha|recaptcha|captcha|proof.of.work|challenge|verification|authorization|sign.?in|log.?in", evidence, re.I)))
    return {"downloadSnippets": snippets, "literalDownloadStrings": literals,
            "possibleAccessChallengeMarkers": challenge,
            "limits": "Static bounded snippets, not complete control-flow proof. No source execution, expression decoding, endpoint request or challenge attempt."}


def discover_download_contract(parser, report):
    discovery = {"scriptReferences": [], "sourceEvidence": [], "endpointRequests": 0,
                 "javascriptExecuted": False, "sourceQualification": False,
                 "next": "Root reads exact static request contract. If verification/auth challenge is required, stop this source; do not work around it."}
    report["downloadContractDiscovery"] = discovery
    same_origin = []
    for script in parser.scripts:
        src = script["src"]
        if src:
            url = urllib.parse.urljoin(PAGE, src)
            same = allowed(url)
            discovery["scriptReferences"].append({"pageLine": script["line"], "literalSrc": src,
                                                   "resolvedUrl": url, "sameOrigin": same})
            if same and url not in same_origin:
                same_origin.append(url)
        elif script["text"]:
            evidence = download_source_evidence(script["text"])
            if evidence["downloadSnippets"]:
                discovery["sourceEvidence"].append({"kind": "inline", "pageLine": script["line"],
                    "bytes": len(script["text"].encode("utf-8")), "sha256": sha(script["text"].encode("utf-8")), **evidence})
    if len(same_origin) > 4:
        raise RuntimeError("More than four official script references; stop for targeted source review")
    total = 0
    for url in same_origin:
        remaining = 1024 * 1024 - total
        if remaining <= 0:
            raise RuntimeError("Official script reads exhaust aggregate 1 MiB bound")
        body, identity = fetch(url, min(SCRIPT_LIMIT, remaining), referer=PAGE)
        total += len(body)
        if total > 1024 * 1024:
            raise RuntimeError("Official script reads exceed aggregate 1 MiB bound")
        evidence = download_source_evidence(body.decode("utf-8-sig", errors="strict"))
        discovery["sourceEvidence"].append({"kind": "referenced-script", "identity": identity, **evidence})
    discovery["possibleAccessChallengeMarkers"] = sorted(set(
        token for source in discovery["sourceEvidence"] for token in source["possibleAccessChallengeMarkers"]))
    discovery["functionEvidenceFound"] = any(source["downloadSnippets"] for source in discovery["sourceEvidence"])
    report["status"] = "DOWNLOAD_CONTRACT_REVIEW_REQUIRED_NO_ENDPOINT_REQUEST"


def safe_member(info):
    p = pathlib.PurePosixPath(info.filename)
    if len(info.filename) > 512 or p.is_absolute() or ".." in p.parts or "\\" in info.filename:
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


def run(out, page_only=False, contract_only=False):
    if out.exists() and any(out.iterdir()):
        raise RuntimeError("Use a fresh empty evidence directory; do not overwrite or mix receipts")
    out.mkdir(parents=True, exist_ok=True)
    report = {"sourcePage": PAGE, "startedUtc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
              "status": "INCOMPLETE", "qualification": False}
    try:
        body, identity = fetch(PAGE, PAGE_LIMIT)
        report["page"] = identity
        parser = PackLinks()
        document = body.decode("utf-8", errors="strict")
        parser.feed(document)
        parser.scan_literals(document)
        report["pageDiscovery"] = {"downloadTagAttributes": parser.tags, "quotedZipLiterals": parser.literals,
                                   "javascriptExecuted": False, "historicalUrlFallback": False}
        links = sorted(parser.urls)
        report["officialArchiveLinks"] = links
        if page_only:
            report["status"] = "PAGE_DISCOVERY_ONLY_NO_ARCHIVE_FETCH"
            return
        if contract_only or not links:
            discover_download_contract(parser, report)
            return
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
        legal_docs = []
        for info in infos:
            name = pathlib.PurePosixPath(info.filename).name
            if info.is_dir() or not re.search(r"licen[cs]e|readme|credits?|attribution|copying|notice|legal|terms", name, re.I):
                continue
            if pathlib.PurePosixPath(name).suffix.lower() not in ("", ".txt", ".md", ".rst"):
                continue
            if info.file_size > 128 * 1024 or len(legal_docs) >= 32 or sum(d["bytes"] for d in legal_docs) + info.file_size > 512 * 1024:
                raise RuntimeError("Archive legal-text evidence exceeds bounded intake; manual review required")
            raw = z.read(info)
            text = raw.decode("utf-8-sig", errors="strict")
            item = {"path": info.filename, "bytes": len(raw), "sha256": sha(raw), "text": text}
            legal_docs.append(item)
            if re.search(r"licen[cs]e", name, re.I):
                licenses.append(item)
        report["licenses"] = licenses
        report["legalDocuments"] = legal_docs
        report["rightsReview"] = {"status": "MANUAL_REVIEW_REQUIRED", "automaticPublicAdmission": False,
                                 "instruction": "Root must read exact LICENSE plus README/CREDITS/ATTRIBUTION/legal documents before selecting any candidate for extraction or publication. A CC0 marker alone is not final rights qualification."}
        if not licenses or not any(re.search(r"CC0|Creative Commons Zero|publicdomain/zero/1\.0", x["text"], re.I) for x in licenses):
            raise RuntimeError("Exact archive CC0 evidence missing; stop before model intake")
        kitchen = [i for i in infos if not i.is_dir() and re.search(r"kitchen|counter", i.filename, re.I)]
        report["kitchenInventory"] = [i.filename for i in kitchen]
        bases = [i for i in kitchen if pathlib.PurePosixPath(i.filename).suffix.lower() in (".glb", ".gltf", ".obj")
                 and re.search(r"cabinet|counter", pathlib.PurePosixPath(i.filename).name, re.I)
                 and not re.search(r"upper|corner|sink|stove|oven|bar", pathlib.PurePosixPath(i.filename).name, re.I)]
        bases.sort(key=lambda i: (pathlib.PurePosixPath(i.filename).suffix.lower() != ".glb", "drawer" not in i.filename.lower(), len(pathlib.PurePosixPath(i.filename).name), i.filename))
        report["eligibleFilenameCandidates"] = [i.filename for i in bases]
        report["modelHeaders"] = []
        for info in bases[:2]:
            if info.file_size > MEMBER_LIMIT:
                raise RuntimeError("Selected GLB exceeds bounded member intake")
            raw = z.read(info)
            if info.filename.lower().endswith(".glb"):
                report["modelHeaders"].append({"path": info.filename, **inspect_glb(raw)})
            else:
                report["modelHeaders"].append({"path": info.filename, "bytes": len(raw), "sha256": sha(raw),
                    "note": "Non-GLB inventory only; no implicit converter or contact qualification"})
        report["status"] = "READ_ONLY_INTAKE_COMPLETE" if report["modelHeaders"] else "LICENSE_AND_INVENTORY_ONLY_NO_BASE_MATCH"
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
    parser.add_argument("--page-only", action="store_true", help="Record bounded public page discovery without any archive GET")
    parser.add_argument("--download-contract-only", action="store_true", help="Read bounded literal inline/referenced official JS source, without any endpoint or archive request")
    args = parser.parse_args()
    run(args.out, args.page_only, args.download_contract_only)
