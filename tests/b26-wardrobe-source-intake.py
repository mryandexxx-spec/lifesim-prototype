"""One pinned CC0 source extraction; no game, geometry authoring or user login."""
import hashlib, http.cookiejar, io, json, pathlib, re, urllib.parse, urllib.request, zipfile

out=pathlib.Path('source-evidence');out.mkdir(exist_ok=True)
opener=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
page=opener.open('https://kenney.nl/assets/furniture-kit',timeout=30).read(200_001)
assert len(page)<200_000
identity='6173736574732f6675726e69747572652d6b6974'
assert identity.encode() in page and b"fetch('https://kenney.nl/download-link/' + _id" in page
reply=json.loads(opener.open('https://kenney.nl/download-link/'+identity,timeout=30).read(20_001))
url=reply['url'];assert urllib.parse.urlparse(url).hostname=='kenney.nl'
# Use the site's normal observed protocol; tickets/cookies never enter evidence.
archive=opener.open(url,timeout=60).read(10_000_001)
sha=lambda b:hashlib.sha256(b).hexdigest()
assert len(archive)==5130729 and sha(archive)=='e67652d0932cee41683f74711c03d3e192a2af9979ef8e6b237711f5482d46b0'
z=zipfile.ZipFile(io.BytesIO(archive));assert z.testzip() is None
names=['Models/GLTF format/bookcaseClosedDoors.glb','License.txt','Isometric/bookcaseClosedDoors_NE.png','Isometric/bookcaseClosedDoors_NW.png']
assert sha(z.read('License.txt'))=='bc0de1a0742cb490f9ed4bae0bd284286ebb27e23149b9917c7d8c0d590b8b29'
for n in names:(out/pathlib.PurePosixPath(n).name).write_bytes(z.read(n))
receipt={'status':'EXACT_SOURCE_EXTRACTION_PASS','scope':'source only, not authoring or runtime qualification','sourcePage':'https://kenney.nl/assets/furniture-kit','pageSha256':sha(page),'archiveBytes':len(archive),'archiveSha256':sha(archive),'selected':[{'path':n,'bytes':len(z.read(n)),'sha256':sha(z.read(n))} for n in names]}
(out/'source-receipt.json').write_text(json.dumps(receipt,indent=2));print(json.dumps(receipt))
