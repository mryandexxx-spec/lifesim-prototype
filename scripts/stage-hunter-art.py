#!/usr/bin/env python3
"""Stage only the approved Hunter artwork release."""
import hashlib,io,json,pathlib,sys,urllib.request,zipfile
URL="https://github.com/mryandexxx-spec/lifesim-prototype/releases/download/hunter-art-v1/lifesim-hunter-art-v1.zip"
ARCHIVE_SHA="19f7b5c6fd41265215ce589c5de2d1d52e1833397eba4e0b42cbf969b96e2a31"
MANIFEST_SHA="3e59578365abccfefb0a0c37cae1affca6c4fca5d49a1ddc0be025707ae5ed63"
NOTICE_SHA="66da2180956acf4acf1aab6578e494b2b859e1b19d9e3588de62eb60dad18a73"
FILES={"NOTICE.txt","art-studio.webp","business-center.webp","city-services.webp","civic-service.webp","cover.webp","editorial.webp","hunt.webp","inbox.webp","kitchen-studio.webp","search.webp","work.webp"}
def digest(data): return hashlib.sha256(data).hexdigest()
def stage(dest,archive=None):
    if archive is None:
        with urllib.request.urlopen(URL,timeout=60) as response:
            data=response.read(215571)
    else: data=pathlib.Path(archive).read_bytes()
    if len(data)!=215570 or digest(data)!=ARCHIVE_SHA: raise RuntimeError("Hunter archive digest mismatch")
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        if len(z.infolist())!=13 or set(z.namelist())!=FILES|{"manifest.json"}: raise RuntimeError("Hunter inventory mismatch")
        if any(f.is_dir() or ((f.external_attr>>16)&0o170000)==0o120000 for f in z.infolist()): raise RuntimeError("Hunter member type")
        raw=z.read("manifest.json")
        if digest(raw)!=MANIFEST_SHA: raise RuntimeError("Hunter manifest digest mismatch")
        manifest=json.loads(raw)
        if manifest.get("schema")!=1 or manifest.get("package")!="hunter-art-v1" or set(manifest["files"])!=FILES: raise RuntimeError("Hunter manifest inventory")
        payload={}
        for name in sorted(FILES):
            row=manifest["files"][name]; content=z.read(name)
            if len(content)!=row["bytes"] or digest(content)!=row["sha256"]: raise RuntimeError("Hunter art mismatch: "+name)
            if name.endswith(".webp") and (content[:4]!=b"RIFF" or content[8:12]!=b"WEBP"): raise RuntimeError("Invalid WebP: "+name)
            payload[name]=content
        if digest(payload["NOTICE.txt"])!=NOTICE_SHA: raise RuntimeError("Hunter notice digest mismatch")
    dest=pathlib.Path(dest)
    if dest.exists(): raise RuntimeError("Hunter destination exists")
    dest.mkdir(parents=True)
    for name,content in payload.items(): (dest/name).write_bytes(content)
    (dest/"manifest.json").write_bytes(raw)
    print("HUNTER_ART_PASS",ARCHIVE_SHA,len(payload),"files + manifest",flush=True)
if __name__=="__main__": stage(sys.argv[1],sys.argv[2] if len(sys.argv)>2 else None)
