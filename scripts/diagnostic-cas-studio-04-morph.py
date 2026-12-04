"""CAS Studio 04 R1: read-only audit of the pinned, already distributed CAS archive."""
import ast, hashlib, json, pathlib, subprocess, tempfile, urllib.request, zipfile

root=pathlib.Path(__file__).resolve().parents[1]
pins={}
for n in ast.parse((root/'scripts/stage-cas-runtime.py').read_text()).body:
    if isinstance(n,ast.Assign) and len(n.targets)==1 and isinstance(n.targets[0],ast.Name) and n.targets[0].id in {'URL','DIGEST','SIZE','MANIFEST'}:
        pins[n.targets[0].id]=ast.literal_eval(n.value)
assert len(pins)==4
assert pins['DIGEST']=='26ac90b30c690e31baf1dcf2b252d19b1527c99fbf9f8a479beb2ae3e8d8c5e8'
with tempfile.TemporaryDirectory() as td:
    dest=pathlib.Path(td)
    archive=dest/'runtime.zip'
    h=hashlib.sha256()
    with urllib.request.urlopen(pins['URL'],timeout=120) as r, archive.open('wb') as out:
        while chunk:=r.read(1048576):
            h.update(chunk);out.write(chunk)
            assert out.tell()<=pins['SIZE'],'oversize'
    assert archive.stat().st_size==pins['SIZE'] and h.hexdigest()==pins['DIGEST'],'archive identity'
    print('MORPH_R1_ARCHIVE',archive.stat().st_size,h.hexdigest(),flush=True)
    with zipfile.ZipFile(archive) as z:
        raw=z.read('RELEASE-MANIFEST.json')
        assert hashlib.sha256(raw).hexdigest()==pins['MANIFEST'],'manifest'
        manifest=json.loads(raw)['files']
        assert len(manifest)==159 and set(z.namelist())==set(manifest)|{'RELEASE-MANIFEST.json'}
        outfits=['male_casualsuit02','male_worksuit01','female_casualsuit02','female_sportsuit01']
        inputs={'i2/rig.json'}
        for sex in ['male','female']:
            inputs.update([f'i2/{sex}-d1.glb',f'i2/{sex}-c.glb'])
        for outfit in outfits:
            inputs.update([f'i2/{outfit}-opaque.glb',f'i2/{outfit}-coverage.json'])
        sources={n for n in manifest if '/' not in n and n.endswith('.mjs')}
        for n in sorted(inputs|sources):
            assert n in manifest,n
            b=z.read(n);m=manifest[n]
            assert len(b)==m['bytes'] and hashlib.sha256(b).hexdigest()==m['sha256'],n
            p=dest/n;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(b)
        for n in ['configure-avatar.mjs','body-worker.mjs']:
            b=(dest/n).read_bytes()
            assert len(b)<131072,n
            print('MORPH_R1_SOURCE_BEGIN',n,len(b),hashlib.sha256(b).hexdigest(),flush=True)
            print(b.decode(),flush=True)
            print('MORPH_R1_SOURCE_END',n,flush=True)
    subprocess.run(['node',str(root/'scripts/diagnostic-cas-studio-04-morph.mjs'),str(dest)],check=True,timeout=360)
