#!/usr/bin/env python3
"""Read-only official Kenney pack intake. No runtime edits or asset conversion.

Run only in the authorized PUBLIC diagnostic runner. Verify the fresh official
page/inline/ID against observed V3 evidence, use its normal GET download-link
contract, inventory the official archive and inspect at most two base GLBs.
The signed archive URL stays in memory. No model is declared qualified.
By default writes only provenance/inventory/license reports. An explicit
--extract-selected-counter flag copies the single root-selected pinned GLB,
its exact license and three exact author previews, never the source archive.
"""
import argparse
import hashlib
import html.parser
import http.cookiejar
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
ORIGIN = "https://kenney.nl"
PACK_PREFIX = "/media/pages/assets/furniture-kit/"
PAGE_LIMIT = 2 * 1024 * 1024
ARCHIVE_LIMIT = 64 * 1024 * 1024
MEMBER_LIMIT = 8 * 1024 * 1024
SCRIPT_LIMIT = 512 * 1024
OBSERVED_PAGE_SHA256 = "5e0297f3e0d9ff2dab9cf69749b687d3121ab246ecee8f60026e7eb64fd146a8"
OBSERVED_INLINE_SHA256 = "a4a81964b55f8a97d084f8e301470a6e54af6a20bce8f9ad7c87a9705aca5485"
OBSERVED_DOWNLOAD_ID = "6173736574732f6675726e69747572652d6b6974"
OBSERVED_DOWNLOAD_PREFIX = "https://kenney.nl/download-link/"
REVIEWED_ARCHIVE_SHA256 = "e67652d0932cee41683f74711c03d3e192a2af9979ef8e6b237711f5482d46b0"
REVIEWED_ARCHIVE_BYTES = 5130729
ARTIFACT_LIMIT = 25_000_000
SELECTED_MODEL = "Models/GLTF format/kitchenCabinetDrawer.glb"
SELECTED_FILES = {
    SELECTED_MODEL: {"bytes": 15384, "sha256": "6f784807e3cadb15b4d2d3db726d93357ea5e6c4f2b6e4c9c064048a2d1d9cfc", "role": "unchanged-source-model"},
    "License.txt": {"bytes": 614, "sha256": "bc0de1a0742cb490f9ed4bae0bd284286ebb27e23149b9917c7d8c0d590b8b29", "role": "exact-source-license"},
    "Isometric/kitchenCabinetDrawer_NE.png": {"bytes": 2616, "role": "unchanged-author-preview"},
    "Isometric/kitchenCabinetDrawer_NW.png": {"bytes": 2672, "role": "unchanged-author-preview"},
    "Side/kitchenCabinetDrawer.png": {"bytes": 2303, "role": "unchanged-author-preview"},
}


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


def fetch(url, limit, referer=None, opener=None):
    if not allowed(url):
        raise RuntimeError("Only the official HTTPS Kenney origin is allowed")
    headers = {"User-Agent": "LifeSim-official-source-intake/1.0", "Accept": "*/*"}
    if referer:
        headers["Referer"] = referer
    opener = opener or urllib.request.build_opener(SameOriginRedirect())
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


class PrivateDownloadError(RuntimeError):
    """Only constant stage/error labels may be placed in this exception."""


def private_fetch(url, limit, opener, stage):
    """Read an observed download contract URL without exposing its URL or headers."""
    try:
        parts = urllib.parse.urlsplit(url)
        if not allowed(url) or parts.fragment or any(ord(c) < 33 for c in url) or len(url) > 8192:
            raise PrivateDownloadError(stage + "_UNEXPECTED_ORIGIN_OR_URL")
        request = urllib.request.Request(url, method="GET", headers={
            "User-Agent": "LifeSim-official-source-intake/1.0", "Accept": "*/*",
            "Referer": PAGE, "Cache-Control": "no-store"})
        with opener.open(request, timeout=30) as response:
            if not allowed(response.geturl()):
                raise PrivateDownloadError(stage + "_UNEXPECTED_FINAL_ORIGIN")
            body = response.read(limit + 1)
            if len(body) > limit:
                raise PrivateDownloadError(stage + "_RESPONSE_EXCEEDS_BOUND")
            identity = {"officialOrigin": ORIGIN, "status": response.status,
                        "contentType": response.headers.get_content_type(), "bytes": len(body), "sha256": sha(body)}
            return body, identity
    except PrivateDownloadError:
        raise
    except urllib.error.HTTPError as error:
        raise PrivateDownloadError(stage + "_HTTP_" + str(int(error.code))) from None
    except Exception as error:
        # urllib errors/redirects may carry the signed URL. Never stringify them.
        raise PrivateDownloadError(stage + "_FAILED_" + type(error).__name__) from None


def fetch_contract_archive(parser, page_identity, report, opener):
    """Follow only the reviewed inline contract; the signed ticket stays in memory."""
    inline = [s for s in parser.scripts if not s["src"] and "function initiateDownload(" in s["text"]]
    ids = [value for tag in parser.tags for key, value in tag["attributes"] if key == "data-download-id"]
    report["contractVerification"] = {"expectedPageSha256": OBSERVED_PAGE_SHA256,
        "expectedInlineSha256": OBSERVED_INLINE_SHA256, "expectedDownloadId": OBSERVED_DOWNLOAD_ID,
        "sourceReceipt": "V3 run 47657741054, inline script at page line 334",
        "javascriptExecuted": False, "signedTicketRetention": "Memory only; URL/path/query/headers never enter reports or errors"}
    if page_identity["sha256"] != OBSERVED_PAGE_SHA256 or page_identity["finalUrl"] != PAGE:
        raise RuntimeError("Official source HTML identity changed; review fresh source before any download request")
    if len(inline) != 1 or sha(inline[0]["text"].encode("utf-8")) != OBSERVED_INLINE_SHA256:
        raise RuntimeError("Observed inline download contract changed; stop for source review")
    if ids != [OBSERVED_DOWNLOAD_ID]:
        raise RuntimeError("Fresh official download ID differs from reviewed source; stop")
    if "fetch('" + OBSERVED_DOWNLOAD_PREFIX + "' + _id" not in inline[0]["text"]:
        raise RuntimeError("Observed download endpoint path differs from reviewed source; stop")
    report["contractVerification"].update({"matched": True, "inlineBytes": len(inline[0]["text"].encode("utf-8")),
        "inlineSha256": OBSERVED_INLINE_SHA256, "method": "GET", "endpointOrigin": ORIGIN,
        "endpointPathPrefix": "/download-link/", "sessionCookies": "In memory only; no user account or credentials supplied"})
    response_body, identity = private_fetch(OBSERVED_DOWNLOAD_PREFIX + ids[0], 64 * 1024, opener, "DOWNLOAD_LINK")
    report["downloadLinkResponse"] = identity
    try:
        payload = json.loads(response_body.decode("utf-8-sig", errors="strict"))
    except Exception:
        raise PrivateDownloadError("DOWNLOAD_LINK_NON_JSON_OR_ACCESS_CHALLENGE") from None
    if not isinstance(payload, dict) or not isinstance(payload.get("url"), str) or not payload["url"]:
        raise PrivateDownloadError("DOWNLOAD_LINK_URL_MISSING_OR_ACCESS_CHALLENGE")
    # Browser location assignment resolves a literal relative URL against the current page.
    try:
        archive_url = urllib.parse.urljoin(PAGE, payload["url"])
        parts = urllib.parse.urlsplit(archive_url)
        if not allowed(archive_url) or parts.fragment or re.search(r"/(?:login|signin|auth|captcha|challenge|verify)(?:/|$)", parts.path, re.I):
            raise PrivateDownloadError("DOWNLOAD_LINK_UNEXPECTED_ORIGIN_OR_ACCESS_CHALLENGE")
    except PrivateDownloadError:
        raise
    except Exception:
        raise PrivateDownloadError("DOWNLOAD_LINK_INVALID_URL") from None
    archive, identity = private_fetch(archive_url, ARCHIVE_LIMIT, opener, "ARCHIVE")
    report["archive"] = identity
    if not archive.startswith(b"PK"):
        raise PrivateDownloadError("ARCHIVE_NOT_ZIP_OR_ACCESS_CHALLENGE")
    return archive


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


def copy_selected_counter(z, out, report):
    """Copy only the five exact root-selected members from the reviewed archive."""
    if report["archive"]["sha256"] != REVIEWED_ARCHIVE_SHA256 or report["archive"]["bytes"] != REVIEWED_ARCHIVE_BYTES:
        raise RuntimeError("Archive differs from manually reviewed V4 source; no extraction")
    data = {}
    records = []
    for name, spec in SELECTED_FILES.items():
        info = z.getinfo(name)
        if info.is_dir() or info.file_size != spec["bytes"] or info.file_size > MEMBER_LIMIT:
            raise RuntimeError("Selected source member identity/size changed; no extraction")
        raw = z.read(info)  # CRC checked; the complete archive is independently SHA256-pinned.
        digest = sha(raw)
        if spec.get("sha256") and digest != spec["sha256"]:
            raise RuntimeError("Selected GLB or LICENSE SHA256 differs from reviewed source; no extraction")
        record = {"archivePath": name, "outputPath": "source/" + name, "role": spec["role"],
                  "bytes": len(raw), "sha256": digest, "crc32": f"{info.CRC:08x}", "modified": False}
        if name.endswith(".png"):
            if len(raw) < 24 or raw[:8] != b"\x89PNG\r\n\x1a\n" or raw[12:16] != b"IHDR":
                raise RuntimeError("Selected author preview is not a PNG; no extraction")
            width, height = struct.unpack_from(">II", raw, 16)
            record.update({"width": width, "height": height})
        data[name] = raw
        records.append(record)
    model_header = inspect_glb(data[SELECTED_MODEL])
    chunk_length = struct.unpack_from("<I", data[SELECTED_MODEL], 12)[0]
    gltf = json.loads(data[SELECTED_MODEL][20:20 + chunk_length])
    def reject_external_uri(value):
        if isinstance(value, dict):
            for key, child in value.items():
                if key == "uri" and (not isinstance(child, str) or not child.startswith("data:")):
                    raise RuntimeError("Selected source GLB references an external resource; no extraction")
                reject_external_uri(child)
        elif isinstance(value, list):
            for child in value:
                reject_external_uri(child)
    reject_external_uri(gltf)
    report["selectedSource"] = {"archiveMember": SELECTED_MODEL, "files": records, "fileCount": len(records),
        "sourceBytes": sum(len(raw) for raw in data.values()), "externalUris": False, "derived": False,
        "qualification": False, "runtimeAdmission": False, "completeArchiveWritten": False,
        "manualSourceRightsReview": {"reviewer": "root", "evidence": "V4 run 47658275182, exact License.txt read before source selection",
            "license": "CC0-1.0", "creditOptional": True, "additionalLegalDocuments": "Only License.txt found in the pinned archive inventory",
            "archiveLicenseVersion": "Furniture Kit (2.0)", "earlierListingVersion": "1.0",
            "versionNote": "Actual downloaded archive license identifies 2.0; the earlier web listing label is not substituted for this exact source receipt."},
        "modelHeader": model_header,
        "purpose": "Exact source and author-preview review only. No adaptation, generated art, model conversion, action changes or runtime publication."}
    report["rightsReview"] = {"status": "PINNED_SOURCE_LICENSE_MANUALLY_REVIEWED_BY_ROOT",
        "automaticPublicAdmission": False, "evidence": "V4 run 47658275182 exact LICENSE and complete legal-document inventory; hashes pinned above",
        "instruction": "Source reuse rights reviewed; geometry/contact/ART/mobile runtime qualification and production admission remain pending."}
    # Reserve covers final status/next fields and budget metadata added after this check.
    report_size = len(json.dumps(report, ensure_ascii=False, indent=2).encode("utf-8")) + 1
    projected = report["selectedSource"]["sourceBytes"] + report_size + 65536
    if projected >= ARTIFACT_LIMIT:
        raise RuntimeError("Selected source plus report exceeds strict 25 MB artifact bound; no extraction")
    report["selectedSource"]["artifactBudget"] = {"strictLimitBytes": ARTIFACT_LIMIT,
        "sourcePlusReportBytesAtCheck": report["selectedSource"]["sourceBytes"] + report_size,
        "reservedAdditionalReportBytes": 65536, "upperBoundBytes": projected}
    for name, raw in data.items():
        destination = out / "source" / pathlib.PurePosixPath(name)
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_bytes(raw)


def run(out, page_only=False, contract_only=False, extract_selected=False):
    if extract_selected and (page_only or contract_only):
        raise RuntimeError("Exact source extraction cannot be combined with discovery-only modes")
    if out.exists() and any(out.iterdir()):
        raise RuntimeError("Use a fresh empty evidence directory; do not overwrite or mix receipts")
    out.mkdir(parents=True, exist_ok=True)
    report = {"sourcePage": PAGE, "startedUtc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
              "status": "INCOMPLETE", "qualification": False}
    try:
        opener = urllib.request.build_opener(SameOriginRedirect(), urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        body, identity = fetch(PAGE, PAGE_LIMIT, opener=opener)
        report["page"] = identity
        parser = PackLinks()
        document = body.decode("utf-8", errors="strict")
        parser.feed(document)
        if page_only or contract_only:
            parser.scan_literals(document)
            report["pageDiscovery"] = {"downloadTagAttributes": parser.tags, "quotedZipLiterals": parser.literals,
                                       "javascriptExecuted": False, "historicalUrlFallback": False}
            report["officialArchiveLinks"] = sorted(parser.urls)
            if page_only:
                report["status"] = "PAGE_DISCOVERY_ONLY_NO_ARCHIVE_FETCH"
            else:
                discover_download_contract(parser, report)
            return
        archive = fetch_contract_archive(parser, identity, report, opener)
        if extract_selected and (report["archive"]["sha256"] != REVIEWED_ARCHIVE_SHA256 or report["archive"]["bytes"] != REVIEWED_ARCHIVE_BYTES):
            raise RuntimeError("Archive changed since manually reviewed V4; no extraction")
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
        if extract_selected:
            copy_selected_counter(z, out, report)
            report["status"] = "SELECTED_SOURCE_EXTRACTED_FOR_REVIEW_NOT_QUALIFIED"
            report["next"] = "Review the exact selected source/author previews and full triangle geometry against the prep.stone contract before adaptation or ART. No runtime admission."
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
    parser.add_argument("--extract-selected-counter", action="store_true", help="Copy only the root-selected, archive/GLB/LICENSE-pinned counter and three exact author previews for review")
    args = parser.parse_args()
    run(args.out, args.page_only, args.download_contract_only, args.extract_selected_counter)
