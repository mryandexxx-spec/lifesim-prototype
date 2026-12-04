#!/usr/bin/env python3
"""Verify the exact archived Pages package without changing any site file."""
import hashlib, json, pathlib, sys, tarfile
base,archive,passport,destination=sys.argv[1:]
dest=pathlib.Path(destination)
p=json.loads(pathlib.Path(passport).read_text())
assert p['head']==base, ('Pages source mismatch',p['head'])
assert not dest.exists(), 'destination must be new'
dest.mkdir()
with tarfile.open(archive,'r:*') as tar:
    for m in tar.getmembers():
        name=pathlib.PurePosixPath(m.name)
        assert not name.is_absolute() and '..' not in name.parts, m.name
        assert m.isdir() or m.isfile(), ('unexpected tar entry',m.name)
    tar.extractall(dest,filter='data')
files={}
for f in sorted(dest.rglob('*')):
    assert not f.is_symlink(), str(f)
    if f.is_file():
        with f.open('rb') as stream:
            files[f.relative_to(dest).as_posix()]={'sha256':hashlib.file_digest(stream,'sha256').hexdigest(),'bytes':f.stat().st_size}
expected=p['files']
missing=set(expected)-set(files); extra=set(files)-set(expected)
different=[k for k in set(expected)&set(files) if files[k]!=expected[k]]
assert not (missing or extra or different), (sorted(missing),sorted(extra),sorted(different))
assert p['fileCount']==len(files) and p['siteBytes']==sum(x['bytes'] for x in files.values())
print('GFX_EXACT_PAGES_PASS',base,p['tree'],len(files),p['siteBytes'],flush=True)
