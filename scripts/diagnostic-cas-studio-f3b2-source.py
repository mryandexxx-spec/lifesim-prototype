"""Diagnostic only; no extraction, runtime execution, asset upload or deploy."""
import ast, hashlib, io, pathlib, tempfile, urllib.request, zipfile
stage=pathlib.Path('scripts/stage-cas-runtime.py').read_text()
pins={}
for n in ast.parse(stage).body:
    if isinstance(n,ast.Assign) and len(n.targets)==1 and isinstance(n.targets[0],ast.Name) and n.targets[0].id in {'URL','DIGEST','SIZE','MANIFEST'}:
        pins[n.targets[0].id]=ast.literal_eval(n.value)
assert len(pins)==4
assert pins['URL']=='https://github.com/mryandexxx-spec/lifesim-prototype/releases/download/cas-runtime-v2/lifesim-cas-runtime-v2.zip'
assert pins['DIGEST']=='26ac90b30c690e31baf1dcf2b252d19b1527c99fbf9f8a479beb2ae3e8d8c5e8'
with tempfile.TemporaryFile() as f:
    h=hashlib.sha256(); size=0
    with urllib.request.urlopen(pins['URL'],timeout=60) as response:
        while chunk:=response.read(1048576):
            size+=len(chunk)
            assert size<=pins['SIZE'],'oversize'
            h.update(chunk); f.write(chunk)
    assert size==pins['SIZE'] and h.hexdigest()==pins['DIGEST'],'archive identity mismatch'
    print('F3B2_ARCHIVE_VERIFIED',size,h.hexdigest(),flush=True)
    f.seek(0)
    with zipfile.ZipFile(f) as z:
        names=z.namelist()
        for file in ('world-g2-runtime.mjs','world-g2-motion.mjs','shared_motion.mjs'):
            found=[name for name in names if name==file or name.endswith('/'+file)]
            assert len(found)==1,(file,found)
            info=z.getinfo(found[0])
            assert info.file_size<131072,file
            raw=z.read(info)
            print('F3B2_SOURCE_BEGIN',file,len(raw),hashlib.sha256(raw).hexdigest(),flush=True)
            for i,line in enumerate(raw.decode('utf-8').splitlines(),1):
                print(f'{i:04d} {line}')
            print('F3B2_SOURCE_END',file,flush=True)
