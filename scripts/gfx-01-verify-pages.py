#!/usr/bin/env python3
"""Verify the deployed Pages archive; the uploader can omit empty .nojekyll."""
import hashlib, json, pathlib, sys, tarfile

EMPTY_MARKER={'sha256':hashlib.sha256(b'').hexdigest(),'bytes':0}

def verify_inventory(expected,actual):
    missing=set(expected)-set(actual); extra=set(actual)-set(expected)
    different=sorted(k for k in set(expected)&set(actual) if actual[k]!=expected[k])
    # Exact, observed packaging exception: only the root, empty Jekyll control
    # marker. Never allow missing runtime files, other dotfiles or a changed marker.
    omitted=[]
    if '.nojekyll' in missing and expected['.nojekyll']==EMPTY_MARKER:
        missing.remove('.nojekyll')
        omitted.append('.nojekyll')
    assert not (missing or extra or different), (sorted(missing),sorted(extra),different)
    return omitted

def self_test():
    marker=EMPTY_MARKER
    runtime={'sha256':hashlib.sha256(b'x').hexdigest(),'bytes':1}
    expected={'index.html':runtime,'.nojekyll':marker}
    assert verify_inventory(expected,dict(expected))==[]
    assert verify_inventory(expected,{'index.html':runtime})==['.nojekyll']
    for want,got in [
        (expected,{'.nojekyll':marker}),
        (expected,{'index.html':marker}),
        (expected,{**expected,'extra.js':runtime}),
        (expected,{'index.html':runtime,'.nojekyll':runtime}),
        ({**expected,'.hidden.js':runtime},expected),
        ({'index.html':runtime,'.nojekyll':runtime},{'index.html':runtime}),
    ]:
        try: verify_inventory(want,got)
        except AssertionError: pass
        else: raise AssertionError('negative inventory control unexpectedly accepted')
    print('GFX_ARCHIVE_INVENTORY_SELF_TEST PASS (8 cases)',flush=True)

def main():
    self_test()
    base,archive,passport,destination=sys.argv[1:]
    dest=pathlib.Path(destination)
    p=json.loads(pathlib.Path(passport).read_text())
    assert p['head']==base, ('Pages source mismatch',p['head'])
    assert not dest.exists(), 'destination must be new'
    dest.mkdir()
    with tarfile.open(archive,'r:*') as tar:
        seen=set()
        for m in tar.getmembers():
            name=pathlib.PurePosixPath(m.name)
            assert not name.is_absolute() and '..' not in name.parts, m.name
            assert m.isdir() or m.isfile(), ('unexpected tar entry',m.name)
            assert name not in seen, ('duplicate tar entry',m.name)
            seen.add(name)
        tar.extractall(dest,filter='data')
    files={}
    for f in sorted(dest.rglob('*')):
        assert not f.is_symlink(), str(f)
        if f.is_file():
            with f.open('rb') as stream:
                files[f.relative_to(dest).as_posix()]={'sha256':hashlib.file_digest(stream,'sha256').hexdigest(),'bytes':f.stat().st_size}
    expected=p['files']
    assert p['fileCount']==len(expected) and p['siteBytes']==sum(x['bytes'] for x in expected.values())
    omitted=verify_inventory(expected,files)
    assert p['fileCount']==len(files)+len(omitted) and p['siteBytes']==sum(x['bytes'] for x in files.values())
    receipt={'mode':'archived-deployed-pages','head':base,'tree':p['tree'],'passportFileCount':p['fileCount'],
             'archiveFileCount':len(files),'archiveBytes':sum(x['bytes'] for x in files.values()),
             'omittedEmptyPackagingMarkers':omitted,'allRuntimeFilesExact':True}
    out=pathlib.Path('artifacts/gfx-01');out.mkdir(parents=True,exist_ok=True)
    (out/'archive-verification.json').write_text(json.dumps(receipt,indent=2)+'\n')
    print('GFX_EXACT_PAGES_PASS',json.dumps(receipt),flush=True)

if __name__=='__main__':
    if sys.argv[1:]==['--self-test']: self_test()
    else: main()
