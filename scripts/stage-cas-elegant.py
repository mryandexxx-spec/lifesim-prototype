"""Stage the pinned male elegant candidate; no source scenes or fit work."""
import hashlib,io,json,pathlib,stat,urllib.request,zipfile
P=pathlib.Path
ROOT=P(__file__).resolve().parents[1]
URL='https://github.com/mryandexxx-spec/lifesim-prototype/releases/download/cas-wardrobe-elegant-v1/lifesim-cas-elegant-v1.zip'
DIGEST='2a3d9cf03f9fad60466ed0c206a1d6b649dda9a162dedbeb5a2f53a4eef18f26'
SIZE=5271991
MANIFEST='8eb356d878d72ddece13f5b225e858b451a26ada9aa73a646398e1ebbdfd7871'
PATHS={
 'models/male_elegantsuit01-morph.glb':'i2/male_elegantsuit01-opaque.glb',
 'coverage/male_elegantsuit01-coverage.json':'i2/male_elegantsuit01-coverage.json',
 'licenses/CC0-1.0.md':'licenses/cas-elegant-v1/CC0-1.0.md',
 'licenses/NOTICE.md':'licenses/cas-elegant-v1/NOTICE.md',
}
def sha(b):return hashlib.sha256(b).hexdigest()
def need(ok,why):
 if not ok:raise ValueError('elegant package '+why)
def install(stage,archive=None):
 manifest_raw=(ROOT/'assets/cas-elegant-v1/manifest.json').read_bytes()
 need(sha(manifest_raw)==MANIFEST,'checked manifest digest')
 manifest=json.loads(manifest_raw)
 need(set(manifest['files'])==set(PATHS),'explicit source allowlist')
 need(sha((stage/'i2/male-d1.glb').read_bytes())==manifest['bodySourceSHA256'],'original body digest')
 raw=P(archive).read_bytes() if archive else urllib.request.urlopen(URL,timeout=120).read()
 need(len(raw)==SIZE and sha(raw)==DIGEST,'archive length or digest')
 with zipfile.ZipFile(io.BytesIO(raw)) as z:
  need(len(z.infolist())==len(PATHS)+1 and set(z.namelist())==set(PATHS)|{'MANIFEST.json'},'exact inventory')
  need(z.read('MANIFEST.json')==manifest_raw,'embedded manifest')
  payload={}
  for source,dest in PATHS.items():
   info=z.getinfo(source);m=manifest['files'][source]
   need(stat.S_IFMT(info.external_attr>>16) in (0,stat.S_IFREG),'nonregular member')
   need(info.file_size==m['bytes'],'member length '+source)
   b=z.read(source);need(len(b)==m['bytes'] and sha(b)==m['sha256'],'member digest '+source)
   payload[dest]=b
  mask=json.loads(payload['i2/male_elegantsuit01-coverage.json'])
  need(mask['asset']=='male_elegantsuit01' and mask['sex']=='male' and mask['axes']==[0,0,0],'coverage identity')
  need(mask['bodySourceSHA256']==manifest['bodySourceSHA256'],'coverage body digest')
  # Validate all bytes before writing fixed allowlisted destinations.
  for dest,b in payload.items():
   p=stage/dest;need(not p.exists(),'destination exists '+dest)
   p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(b)
  (stage/'licenses/cas-elegant-v1/MANIFEST.json').write_bytes(manifest_raw)
 print('CAS_ELEGANT_PACKAGE',DIGEST,json.dumps({'files':len(payload),'modelBytes':manifest['files']['models/male_elegantsuit01-morph.glb']['bytes'],'body':manifest['bodySourceSHA256']},separators=(',',':')),flush=True)
