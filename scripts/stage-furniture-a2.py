#!/usr/bin/env python3
"""Stage only the exact, attributed sofa.classic A2 runtime release.
No private repository access, archive extraction, or credentials.
"""
import argparse, hashlib, io, json, pathlib, stat, urllib.request, zipfile

ROOT=pathlib.Path(__file__).resolve().parents[1]
DEST=ROOT/'assets/furniture/meshy-room-v3'
URL='https://github.com/mryandexxx-spec/lifesim-prototype/releases/download/furniture-sofa-a2-v1/lifesim-sofa-a2-v1.zip'
ARCHIVE_SHA='93adc3d9df8b8c3350625b2f2fd3f2b723d0a2c90e9b9122517c12cd978e3bd1'
ARCHIVE_BYTES=499094
MANIFEST_SHA='5e6c420d18644761598602e10e18a0820eb174191b0ebdcf72ee09b33ae82e9e'
FILES={
    'sofa.classic.a2-7593093b.glb':{'bytes':570740,'sha256':'7593093bccb83fe6e4b74d77c789fcf4ce0a0fa9e1a06064cbfb0dacdb72d897'},
    'thumbnails/sofa.classic.a2-7593093b.png':{'bytes':51107,'sha256':'2dee63b4aaa4f8693fc36d13f405a48c76f01253c0afe9e526bef773e967ab2c'},
    'sofa.classic.a2-7593093b.NOTICE.txt':{'bytes':557,'sha256':'9b77125138aa1afad62a994fe189e1304b622fddfb6abb1f75c4b7b0db301b10'}
}
def digest(b):return hashlib.sha256(b).hexdigest()
def verify_file(data,expected):
    return len(data)==expected['bytes'] and digest(data)==expected['sha256']
def stage(archive=None):
    if any((DEST/p).is_symlink() for p in FILES):raise RuntimeError('Unexpected sofa release symlink')
    if archive is None and all((DEST/p).is_file() and verify_file((DEST/p).read_bytes(),e) for p,e in FILES.items()):
        print('SOFA_A2_RELEASE PASS existing exact bytes',flush=True);return
    if archive is None:
        with urllib.request.urlopen(URL,timeout=40) as response:
            archive=response.read(ARCHIVE_BYTES+1)
    if len(archive)!=ARCHIVE_BYTES or digest(archive)!=ARCHIVE_SHA:
        raise RuntimeError('Wrong sofa release archive length/hash')
    with zipfile.ZipFile(io.BytesIO(archive)) as z:
        names=z.namelist()
        if len(names)!=len(set(names)) or set(names)!=set(FILES)|{'RELEASE-MANIFEST.json'}:
            raise RuntimeError('Unexpected sofa release entries')
        if any(i.is_dir() or stat.S_ISLNK(i.external_attr>>16) for i in z.infolist()):
            raise RuntimeError('Unexpected archive member type')
        m=z.read('RELEASE-MANIFEST.json')
        if digest(m)!=MANIFEST_SHA or json.loads(m)!={'version':1,'sku':'sofa.classic','files':FILES}:
            raise RuntimeError('Wrong sofa release manifest')
        payload={}
        for p,e in FILES.items():
            if z.getinfo(p).file_size!=e['bytes']:raise RuntimeError('Wrong member length '+p)
            b=z.read(p)
            if not verify_file(b,e):raise RuntimeError('Wrong member hash '+p)
            payload[p]=b
    # Never extract arbitrary paths; commit only fixed allowlisted files, after
    # validating every byte. Existing conflicting content is not overwritten.
    for p,b in payload.items():
        dest=DEST/p
        if dest.exists() and dest.read_bytes()!=b:raise RuntimeError('Conflicting staged file '+p)
    for p,b in payload.items():
        dest=DEST/p;dest.parent.mkdir(parents=True,exist_ok=True)
        if not dest.exists():dest.write_bytes(b)
    print('SOFA_A2_RELEASE PASS '+ARCHIVE_SHA,flush=True)
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--archive',type=pathlib.Path)
    args=parser.parse_args()
    stage(args.archive.read_bytes() if args.archive else None)
