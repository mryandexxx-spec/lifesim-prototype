"""Fetch only the pinned public runtime package; verify before extracting."""
import hashlib, json, pathlib, stat, sys, tempfile, urllib.request, zipfile
P=pathlib.Path
URL='https://github.com/mryandexxx-spec/lifesim-prototype/releases/download/cas-runtime-v1/lifesim-cas-runtime-v1.zip'
DIGEST='064fb772d6a71f487d346bc5556d7a1a138fdf35e9327b4cffc00b029da3b411'
MANIFEST='f8e010ce9e6e7d76e7201c45efe3bd8d10152870e971a017da77c85d4a167fc9'
SIZE=208792163
LICENSES=('Anny-Apache-2.0.txt','Anny-MPFB-CC0.md','KinemIQ-v1.0-CC0.txt','PlayCanvas-v2.24.1-MIT.txt','THIRD-PARTY-NOTICES.txt')
ROOT={'index.html','body-worker.mjs','browser_lab.mjs','configure-avatar.mjs','profiles.json','recipe.mjs','shared_motion.mjs','textures.json','verified-cache.mjs','world-motion.mjs','world-runtime.mjs'}
def sha(b):return hashlib.sha256(b).hexdigest()
def require(ok,why):
 if not ok:raise ValueError(why)
def safe(n):
 p=pathlib.PurePosixPath(n)
 return n==p.as_posix() and not p.is_absolute() and '..' not in p.parts and '\\' not in n and (n in ROOT or n=='build/playcanvas.mjs' or n in {'licenses/'+x for x in LICENSES} or (len(p.parts)>1 and p.parts[0] in {'models','textures','runtime','i2'} and p.suffix in {'.png','.glb','.bin','.json','.casgz'}))

def world_f2(stage):
 # Original release and manifest remain immutable; this is application code.
 source=(stage/'world-runtime.mjs').read_text()
 def sub(a,b):
  nonlocal source
  require(source.count(a)==1,'world F2 exact anchor '+a[:90])
  source=source.replace(a,b,1)
 sub("import * as pc from 'playcanvas';","import * as pc from 'playcanvas';\nimport {makeSeatContact} from '../src/a5-seat-contact.mjs';\nimport {SEAT_CLIPS} from '../src/a5-seat-contract.mjs';")
 sub("const clips=['Toyxyz_Idle_relaxed','Toyxyz_Walk_forwards'];","const clips=['Toyxyz_Idle_relaxed','Toyxyz_Walk_forwards',...Object.values(SEAT_CLIPS)];")
 sub("model.anim.assignAnimation(name,track,undefined,1,true)","model.anim.assignAnimation(name,track,undefined,1,name==='Toyxyz_Idle_relaxed'||name==='Toyxyz_Walk_forwards'||name===SEAT_CLIPS.hold)")
 sub("const a=row.current;const show=!!(a&&row.present&&row.supported);","""const a=row.current;let show=!!(a&&row.present&&row.supported);
  if(a&&row.contact&&row.present){
   if(row.contactFailure===row.contact.targetId){show=false;}
   else try{a.wrapper.enabled=true;if(!a.seatContact)throw Error(a.seatBuildError||'contact unavailable');show=a.seatContact.update(row.contact);a.worldMode='seat';row.contactError=null;}
   catch(e){a.seatContact?.reset();show=false;row.contactError=String(e);row.contactFailure=row.contact.targetId;a.worldMode='seat';}
  }else if(a&&a.worldMode==='seat'){a.seatContact?.reset();a.worldMode='Toyxyz_Idle_relaxed';row.contactError=null;row.contactFailure=null;}""")
 sub("a.model.anim.speed=show&&!row.paused?1:0;","a.model.anim.speed=show&&!row.paused&&!row.contact?1:0;")
 sub("if(!show)return;\n  a.wrapper.setLocalEulerAngles","if(!show||row.contact)return;\n  a.wrapper.setLocalEulerAngles")
 sub("candidate.wrapper.setLocalPosition(0,0,0);\n   candidate.worldMode","candidate.wrapper.setLocalPosition(0,0,0);\n   try{candidate.seatContact=makeSeatContact(candidate,q.bytes);}catch(e){candidate.seatBuildError=String(e);}\n   candidate.worldMode")
 sub("update(id,node,pose,actor,appearance,paused,dt){","update(id,node,pose,actor,appearance,paused,dt,contact=null){")
 sub("row.present=!!pose&&node.enabled;row.paused=paused;","row.present=!!pose&&node.enabled;row.paused=paused;row.contact=contact;")
 sub("error:row.error||null,recipe:","error:row.error||null,contactError:row.contactError||row.current?.seatBuildError||null,contact:row.current?.seatContact?.info||null,recipe:")
 (stage/'world-runtime-f2.mjs').write_text(source)

def restore(archive,dest,notices):
 require(archive.stat().st_size==SIZE and sha(archive.read_bytes())==DIGEST,'release archive digest')
 with zipfile.ZipFile(archive) as z:
  raw=z.read('RELEASE-MANIFEST.json')
  require(sha(raw)==MANIFEST,'manifest digest')
  f=json.loads(raw)['files']
  require(len(f)==148 and set(z.namelist())==set(f)|{'RELEASE-MANIFEST.json'} and len(z.namelist())==149,'exact member set')
  require(all(safe(n) for n in f),'runtime allowlist')
  for i in z.infolist():require(stat.S_IFMT(i.external_attr>>16)==stat.S_IFREG,'nonregular archive member')
  for n,m in f.items():
   require(z.getinfo(n).file_size==m['bytes'],'member length '+n)
   require(sha(z.read(n))==m['sha256'],'member hash '+n)
  for n in LICENSES:require(z.read('licenses/'+n)==(notices/n).read_bytes(),'license mismatch '+n)
  require(not dest.exists(),'destination exists')
  dest.parent.mkdir(parents=True,exist_ok=True)
  with tempfile.TemporaryDirectory(dir=dest.parent) as tmp:
   stage=P(tmp)/'bundle';stage.mkdir()
   for n in sorted(f):
    p=stage/n;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(z.read(n))
   (stage/'RELEASE-MANIFEST.json').write_bytes(raw)
   world_f2(stage)
   stage.rename(dest)
 print('CAS_RUNTIME_VERIFIED',DIGEST,len(f))
if __name__=='__main__':
 dest=P(sys.argv[1]);notices=P(__file__).resolve().parents[1]/'licenses/cas-a5'
 if len(sys.argv)>2:restore(P(sys.argv[2]),dest,notices)
 else:
  with tempfile.TemporaryDirectory() as t:
   archive=P(t)/'runtime.zip'
   with urllib.request.urlopen(URL,timeout=120) as r,archive.open('wb') as w:
    while True:
     b=r.read(1024*1024)
     if not b:break
     w.write(b);require(w.tell()<=SIZE,'oversized archive')
   restore(archive,dest,notices)
