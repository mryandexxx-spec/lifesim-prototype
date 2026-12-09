#!/usr/bin/env python3
"""Stage only exact, rights-qualified sofa.classic A2 and chair.cross B1 runtime releases.
No private repository access, archive extraction, or credentials.
"""
import argparse, hashlib, io, json, pathlib, stat, urllib.request, zipfile, subprocess, sys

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
CHAIR_URL="https://github.com/mryandexxx-spec/lifesim-prototype/releases/download/furniture-chair-b1-v1/lifesim-chair-b1-v1.zip"
CHAIR_ARCHIVE_SHA='642d3fe7438a51071fce378ebb98927b596fe1d404c0687dec546e4b639faf1a'
CHAIR_ARCHIVE_BYTES=479617
CHAIR_MANIFEST_SHA='51f8877d8653d4a71947aa34f037cacc74f26c003e9ab8e9c7eab8d971954122'
CHAIR_FILES={"chair.cross.b1-eaf8d0a9.glb":{"bytes":490752,"sha256":"eaf8d0a9ea03719d71ff57a4cb5288ff2cc6bd859ea9591cd66c64b6f21647ac"},"thumbnails/chair.cross.b1-eaf8d0a9.png":{"bytes":21874,"sha256":"e93e9415e1dee575f3330332abaaa540e933658791b6fe1e2040d8552f84a64a"},"chair.cross.b1-eaf8d0a9.NOTICE.txt":{"bytes":413,"sha256":"cabb4408268fe4e55bcc6b8d8da1cf729e384318d8c3094e3c4214a585a7404b"}}
def stage(archive=None,*,sku='sofa.classic',url=URL,archive_sha=ARCHIVE_SHA,archive_bytes=ARCHIVE_BYTES,manifest_sha=MANIFEST_SHA,files=FILES):
    if any((DEST/p).is_symlink() for p in files):raise RuntimeError('Unexpected furniture release symlink')
    if archive is None and all((DEST/p).is_file() and verify_file((DEST/p).read_bytes(),e) for p,e in files.items()):
        print(sku+' RELEASE PASS existing exact bytes',flush=True);return
    if archive is None:
        with urllib.request.urlopen(url,timeout=40) as response:
            archive=response.read(archive_bytes+1)
    if len(archive)!=archive_bytes or digest(archive)!=archive_sha:
        raise RuntimeError('Wrong furniture release archive length/hash')
    with zipfile.ZipFile(io.BytesIO(archive)) as z:
        names=z.namelist()
        if len(names)!=len(set(names)) or set(names)!=set(files)|{'RELEASE-MANIFEST.json'}:
            raise RuntimeError('Unexpected furniture release entries')
        if any(i.is_dir() or stat.S_ISLNK(i.external_attr>>16) for i in z.infolist()):
            raise RuntimeError('Unexpected archive member type')
        m=z.read('RELEASE-MANIFEST.json')
        if digest(m)!=manifest_sha or json.loads(m)!={'version':1,'sku':sku,'files':files}:
            raise RuntimeError('Wrong furniture release manifest')
        payload={}
        for p,e in files.items():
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
    print(sku+' RELEASE PASS '+archive_sha,flush=True)
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--archive',type=pathlib.Path)
    args=parser.parse_args()
    stage(args.archive.read_bytes() if args.archive else None)
    if args.archive is None:
        stage(sku='chair.cross',url=CHAIR_URL,archive_sha=CHAIR_ARCHIVE_SHA,archive_bytes=CHAIR_ARCHIVE_BYTES,manifest_sha=CHAIR_MANIFEST_SHA,files=CHAIR_FILES)
        subprocess.run([sys.executable,str(ROOT/'scripts/stage-prep-oak.py')],check=True)
        subprocess.run([sys.executable,str(ROOT/'scripts/stage-coffee-table-s2.py')],check=True)
