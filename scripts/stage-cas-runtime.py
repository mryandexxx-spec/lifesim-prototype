"""Fetch only the pinned public runtime package; verify before extracting."""
import gzip, hashlib, json, pathlib, re, stat, sys, tempfile, urllib.request, zipfile
P=pathlib.Path
URL='https://github.com/mryandexxx-spec/lifesim-prototype/releases/download/cas-runtime-v2/lifesim-cas-runtime-v2.zip'
DIGEST='26ac90b30c690e31baf1dcf2b252d19b1527c99fbf9f8a479beb2ae3e8d8c5e8'
MANIFEST='3b4fe93dd8325b7c25c0b2340b522f63a841d3d9661f53e63a4894ba3b5752e3'
SIZE=210146691
LICENSES=('Anny-Apache-2.0.txt','Anny-MPFB-CC0.md','KinemIQ-v1.0-CC0.txt','PlayCanvas-v2.24.1-MIT.txt','THIRD-PARTY-NOTICES.txt','Meshy-Service-Assets-NOTICE.txt')
ROOT={'index.html','body-worker.mjs','browser_lab.mjs','configure-avatar.mjs','profiles.json','recipe.mjs','shared_motion.mjs','textures.json','verified-cache.mjs','world-motion.mjs','world-runtime.mjs','world-g2-runtime.mjs','world-g2-motion.mjs','world-g2-seat.mjs'}
def sha(b):return hashlib.sha256(b).hexdigest()
def require(ok,why):
 if not ok:raise ValueError(why)
def safe(n):
 p=pathlib.PurePosixPath(n)
 return n==p.as_posix() and not p.is_absolute() and '..' not in p.parts and '\\' not in n and (n in ROOT or n=='build/playcanvas.mjs' or n in {'licenses/'+x for x in LICENSES} or (len(p.parts)>1 and p.parts[0] in {'models','textures','runtime','i2'} and p.suffix in {'.png','.glb','.bin','.json','.casgz'}))
def phase_runtime(stage):
 # Original 159 files and manifest stay immutable. Generate only two
 # application modules, after the release hashes and notices are verified.
 def replace_exact(text,old,new):
  require(text.count(old)==1,'G2 phase patch anchor '+old)
  return text.replace(old,new,1)
 seat=(stage/'world-g2-seat.mjs').read_text()
 seat=replace_exact(seat,"import * as pc from 'playcanvas';","import * as pc from 'playcanvas';\nimport {g2SeatSourceTime} from '../src/a5-g2-phase.mjs';")
 seat=replace_exact(seat,"time=(1-weight)*DURATION,layer=model.anim.baseLayer","time=g2SeatSourceTime(weight),layer=model.anim.baseLayer")
 seat=replace_exact(seat,"import * as pc from 'playcanvas';","import * as pc from 'playcanvas';\nimport {transferSeatMarker} from '../src/a5-g2-marker.mjs';")
 seat=replace_exact(seat,"makeSeatAdapter(a,bytes,receipt){","makeSeatAdapter(a,bytes,receipt,referenceBytes=null,bank=null){")
 seat=replace_exact(seat,"require(qualifiedGrid(p.sex,p.axes),'marker grid unsupported');","require(qualifiedGrid(p.sex,p.axes)||referenceBytes&&bank,'marker reference missing');")
 seat=replace_exact(seat,"const flatRefs=deriveFlatFeet(bytes)","if(referenceBytes)m.contact=transferSeatMarker(referenceBytes,bytes,bank,m.contact);\n const flatRefs=deriveFlatFeet(bytes)")
 (stage/'world-g2-seat-phase.mjs').write_text(seat)
 runtime=(stage/'world-g2-runtime.mjs').read_text()
 runtime=replace_exact(runtime,"'./world-g2-seat.mjs'","'./world-g2-seat-phase.mjs'")
 runtime=replace_exact(runtime,"if(qualifiedGrid(p.sex,p.axes))candidate.seatAdapter=await makeSeatAdapter(candidate,q.bytes,receipt.banks[p.sex]);",'''try{
    if(qualifiedGrid(p.sex,p.axes))candidate.seatAdapter=await makeSeatAdapter(candidate,q.bytes,receipt.banks[p.sex]);
    else{
     const reference=await configureBody(p.sex,p.sex==='female'?[1,-1,0]:[-1,1,0],p.outfit);
     const bank=await bankFor(p.sex,receipt.banks[p.sex]);
     candidate.seatAdapter=await makeSeatAdapter(candidate,q.bytes,receipt.banks[p.sex],reference.bytes,bank);
    }
   }catch(e){candidate.seatSetupError=String(e);}''')
 runtime=replace_exact(runtime,"}else if(a&&a.worldMode==='seat'){a.seatAdapter.reset();a.worldMode='Toyxyz_Idle_relaxed';row.failedContact=null;row.contactError=null;}","}else if(a&&a.worldMode==='seat'){a.seatAdapter.reset();a.worldMode='Toyxyz_Idle_relaxed';row.failedContact=null;row.contactError=null;}else if(a&&row.contact&&!a.seatAdapter){show=false;row.contactError=a.seatSetupError||'G2 seat adapter unavailable';}else if(!row.contact){row.contactError=null;}")
 # Connect the existing verified motion bank to native phases; no new
 # clips or change to the G2 seat controller/release hashes.
 runtime=replace_exact(runtime,"import * as pc from 'playcanvas';","import * as pc from 'playcanvas';\nimport {A5_MOTION_CLIPS,a5CarryAnchor} from '../src/a5-world-motion-policy.mjs';")
 runtime=replace_exact(runtime,"const clips=['Toyxyz_Idle_relaxed','Toyxyz_Walk_forwards',CLIP];","const clips=[...Object.values(A5_MOTION_CLIPS),CLIP];")
 runtime=replace_exact(runtime,"const mode=row.moving?'Toyxyz_Walk_forwards':'Toyxyz_Idle_relaxed';","const mode=row.motion?.clip||(row.moving?A5_MOTION_CLIPS.walk:A5_MOTION_CLIPS.idle);\n  if(row.motion?.care?.pose){const p=row.motion.care.pose;a.wrapper.setPosition(p.x,p.y,p.z);a.wrapper.setEulerAngles(p.pitch||0,p.yaw||0,p.roll||0);}else {a.wrapper.setLocalPosition(0,0,0);if(Number.isFinite(row.motion?.yaw))a.wrapper.setLocalEulerAngles(0,row.motion.yaw,0);}\n  if(row.motion?.locomotion&&!row.moving)a.model.anim.speed=0;")
 runtime=replace_exact(runtime,"update(id,node,pose,actor,appearance,paused,dt,contact){","update(id,node,pose,actor,appearance,paused,dt,contact,motion=null){")
 runtime=replace_exact(runtime,"row.present=!!pose&&node.enabled;row.paused=paused;row.contact=contact;","row.present=!!pose&&node.enabled;row.paused=paused;row.contact=contact;row.motion=motion;")
 runtime=replace_exact(runtime,"row.supported=!!actor&&(!actor.action||actor.action.phase==='walking');","row.supported=!!actor&&(!actor.action||actor.action.phase==='walking'||Boolean(motion?.clip));")
 runtime=replace_exact(runtime,"const rows=new Map();let queue=Promise.resolve();",'''const rows=new Map();let queue=Promise.resolve();
 function carryAnchor(id){
  const row=rows.get(id),a=row?.current;
  if(!a?.wrapper.enabled||!row.motion?.prop||a.worldMode!==A5_MOTION_CLIPS.carry)return null;
  const left=a.bones.find(b=>b.name==='wrist.L'),right=a.bones.find(b=>b.name==='wrist.R');
  if(!left||!right)return null;
  const forward=a.wrapper.getWorldTransform().transformVector(new pc.Vec3(0,0,1));
  const anchor=a5CarryAnchor(left.getPosition(),right.getPosition(),forward);
  return anchor?{...anchor,kind:row.motion.prop}:null;
 }''')
 runtime=replace_exact(runtime,"  remove,\n  distinctBones()","  remove,carryAnchor,\n  distinctBones()")
 runtime=replace_exact(runtime,"mode:row.current?.worldMode||null,animationTime:","mode:row.current?.worldMode||null,carry:carryAnchor(row.id),animationTime:")
 # Apply existing original game controllers to the verified CAS joints.
 runtime=replace_exact(runtime,"import {A5_MOTION_CLIPS,a5CarryAnchor} from '../src/a5-world-motion-policy.mjs';","import {A5_MOTION_CLIPS,a5CarryAnchor} from '../src/a5-world-motion-policy.mjs';\nimport {createA5SpecialMotion} from '../src/a5-world-special-motion.mjs';")
 runtime=replace_exact(runtime,"function dispose(a){\n a.wrapper.destroy();","function dispose(a){\n a.specialAdapter?.destroy();a.wrapper.destroy();")
 runtime=replace_exact(runtime,"  const a=row.current;let show=!!(a&&row.present&&row.supported);","  const a=row.current;let show=!!(a&&row.present&&row.supported);\n  const special=row.motion?.special;\n  if(a?.specialClock&&(!special||row.contact)){if(!row.contact){a.model.anim.baseLayer.playing=true;a.model.anim.baseLayer.play(A5_MOTION_CLIPS.idle);a.worldMode=A5_MOTION_CLIPS.idle;}a.specialClock=false;}")
 runtime=replace_exact(runtime,"  if(!show||row.contact&&a.seatAdapter)return;",'''  row.specialError=null;
  if(!show||!special)a.specialAdapter?.clear();
  function applySpecial(){
   try{
    if(!a.specialAdapter)a.specialAdapter=createA5SpecialMotion(pc,a);
    a.specialAdapter.apply(special);
   }catch(e){row.specialError=String(e);a.specialAdapter?.clear();a.wrapper.enabled=false;for(const n of row.fallback)n.enabled=true;}
  }
  if(!show)return;
  if(row.contact&&a.seatAdapter){if(['reading','meal'].includes(special?.kind))applySpecial();return;}''')
 runtime=replace_exact(runtime,"  if(a.worldMode!==mode){a.model.anim.baseLayer.transition(mode,.2,0);a.worldMode=mode;}",'''  if(special){
   const layer=a.model.anim.baseLayer;
   if(!a.specialClock||layer.activeState!==A5_MOTION_CLIPS.idle){layer.play(A5_MOTION_CLIPS.idle);a.specialClock=true;}
   // A deterministic fresh authored base for every simulation sample.
   // Paused frames sample the same pose instead of accumulating offsets.
   layer.playing=false;layer.activeStateCurrentTime=0;a.model.anim.speed=0;
   a.worldMode='special:'+special.kind;applySpecial();return;
  }
  if(a.worldMode!==mode){a.model.anim.baseLayer.transition(mode,.2,0);a.worldMode=mode;}''')
 runtime=replace_exact(runtime,"carry:carryAnchor(row.id),animationTime:","carry:carryAnchor(row.id),special:row.current?.specialAdapter?.info??null,specialError:row.specialError??null,animationTime:")
 (stage/'world-g2-runtime-phase.mjs').write_text(runtime)
def editor_runtime(stage,files):
 # Preserve all pinned bytes. Generate a separate production-editor entry
 # and modules after verification, just like the existing G2 derivatives.
 root_modules=sorted(n for n in ROOT if n.endswith('.mjs') and not n.startswith('world-'))
 mapping={n:'editor-'+n for n in root_modules}
 for n in root_modules:
  source=(stage/n).read_text()
  for old,new in mapping.items():
   source=source.replace("'./"+old+"'","'./"+new+"'").replace('"./'+old+'"','"./'+new+'"')
  if n=='browser_lab.mjs':
   source,count=re.subn(r"(new Worker\(['\"]\./editor-body-worker\.mjs['\"])",r"\1+location.search",source)
   require(count==1,'editor worker session wiring')
  (stage/mapping[n]).write_text(source)
 html=(stage/'index.html').read_text()
 require('browser_lab.mjs' in html,'editor entry anchor')
 (stage/'editor.html').write_text(html.replace('browser_lab.mjs',mapping['browser_lab.mjs']))
 p=stage/mapping['verified-cache.mjs'];s=p.read_text()
 def patch(old,new):
  nonlocal s
  require(s.count(old)==1,'editor cache anchor '+old)
  s=s.replace(old,new,1)
 # Use the same decoded SHA-verified IndexedDB cache as world rendering.
 # Improve only lossless GLB wire sizes where measured improvement warrants
 # extra derived bytes. Never change authored GLB geometry or original hashes.
 match=re.search(r'const transport=(\{[^\n]*\});',s)
 require(match is not None,'transport map')
 transport=json.loads(match.group(1));audit=[]
 glbs=sorted((n for n in files if n.endswith('.glb')),key=lambda n:files[n]['bytes'],reverse=True)
 for i,n in enumerate(glbs):
  size=files[n]['bytes'];previous=transport.get(n,{}).get('bytes',size);wire=previous
  if i<4 and size>=65536:
   raw=(stage/n).read_bytes();packed=gzip.compress(raw,compresslevel=9,mtime=0)
   if previous-len(packed)>=max(65536,previous*.02):
    require(gzip.decompress(packed)==raw,'editor GLB lossless')
    path=n+'.editor.casgz';(stage/path).write_bytes(packed)
    transport[n]={'path':path,'bytes':len(packed),'sha256':sha(packed)};wire=len(packed)
  audit.append({'asset':n,'decodedBytes':size,'previousWireBytes':previous,'editorWireBytes':wire})
 report={'glbs':len(audit),'decodedBytes':sum(x['decodedBytes'] for x in audit),'previousWireBytes':sum(x['previousWireBytes'] for x in audit),'editorWireBytes':sum(x['editorWireBytes'] for x in audit),'assets':audit}
 (stage/'editor-glb-budget.json').write_text(json.dumps(report,indent=2))
 print('CAS_EDITOR_GLB_BUDGET',json.dumps({k:v for k,v in report.items() if k!='assets'}),flush=True)
 s=s[:match.start(1)]+json.dumps(transport,separators=(',',':'))+s[match.end(1):]
 helpers=r"""
const editorSession=new URL(location.href).searchParams.get('cas-session');
let editorChannel=null;
try{if(editorSession&&typeof window==='undefined'&&typeof BroadcastChannel==='function')editorChannel=new BroadcastChannel('lifesim-cas-assets-'+editorSession)}catch{}
function editorReport(key,state,source='',loaded=0,total=0){
 if(!editorSession)return;
 const data={type:'cas-asset-progress',session:editorSession,key,state,source,loaded,total};
 try{if(typeof window!=='undefined')window.parent.postMessage(data,location.origin);else editorChannel?.postMessage(data)}catch{}
}
async function cacheDeadline(promise,ms){
 let timer;
 try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('CAS cache timeout')),ms)})])}
 finally{clearTimeout(timer)}
}
async function editorRead(res,meta,key){
 editorReport(key,'network','network',0,meta.bytes);
 if(!res.body?.getReader){
  const b=await res.arrayBuffer();editorReport(key,'network','network',b.byteLength,meta.bytes);return b;
 }
 const reader=res.body.getReader(),out=new Uint8Array(meta.bytes);let offset=0,last=0;
 try{
  for(;;){
   const {done,value}=await reader.read();if(done)break;
   if(offset+value.byteLength>out.byteLength)throw Error('asset exceeds receipt '+key);
   out.set(value,offset);offset+=value.byteLength;
   const now=Date.now();if(now-last>=120){editorReport(key,'network','network',offset,meta.bytes);last=now}
  }
 }catch(e){try{await reader.cancel()}catch{}throw e}
 finally{reader.releaseLock()}
 if(offset!==meta.bytes)throw Error('asset length '+key);
 editorReport(key,'network','network',offset,meta.bytes);return out.buffer;
}
"""
 # Keep actual SHA checks and fallback to independently verified raw bytes
 # if native gzip is unsupported/broken on the device.
 start=s.index('export async function fetchOriginal(');end=s.index('export async function verifiedFetch(',start)
 s=s[:start]+helpers+r"""
export async function fetchOriginal(key,m,url,allowPacked=true){
 const packed=transport[key];
 if(allowPacked&&packed&&typeof DecompressionStream==='function'){
  try{
   const r=await fetch(new URL(packed.path,import.meta.url));
   if(!r.ok)throw Error('packed HTTP '+r.status+' '+key);
   const bytes=await editorRead(r,packed,key);
   editorReport(key,'verifying','network',packed.bytes,packed.bytes);
   if(!await valid(bytes,packed))throw Error('packed transport integrity '+key);
   editorReport(key,'decoding','network',packed.bytes,packed.bytes);
   const decoded=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
   if(!await valid(decoded,m))throw Error('immutable asset integrity '+key);
   const type=key.endsWith('.json')?'application/json':key.endsWith('.png')?'image/png':key.endsWith('.glb')?'model/gltf-binary':'application/octet-stream';
   return {bytes:decoded,type,wireBytes:packed.bytes};
  }catch(e){console.warn('CAS_PACKED_FALLBACK',key,String(e))}
 }
 const res=await fetch(url);if(!res.ok)throw Error('asset HTTP '+res.status+' '+key);
 const b=await editorRead(res,m,key);editorReport(key,'verifying','network',m.bytes,m.bytes);
 if(!await valid(b,m))throw Error('immutable asset integrity '+key);
 return {bytes:b,type:res.headers.get('Content-Type'),wireBytes:m.bytes};
}
"""+s[end:]
 patch("const hit=await cacheRead(key);","editorReport(key,'checking','',0,m.bytes);\n  const hit=await cacheDeadline(cacheRead(key),2500);")
 patch("counts.hits++;return response(hit.bytes,hit.type)","counts.hits++;editorReport(key,'cached','cache',m.bytes,m.bytes);return response(hit.bytes,hit.type)")
 patch("await cacheDelete(key);","await cacheDeadline(cacheDelete(key),2500);")
 patch("const {bytes:b,type}=await fetchOriginal(key,m,url);","let result;try{result=await fetchOriginal(key,m,url)}catch(e){editorReport(key,'error','network');throw e}\n const {bytes:b,type,wireBytes=m.bytes}=result;")
 patch("try{await cacheWrite(key,{bytes:b,type})}","editorReport(key,'saving','network',wireBytes,wireBytes);\n try{await cacheDeadline(cacheWrite(key,{bytes:b,type}),3000)}")
 patch("return response(b,type)\n}","editorReport(key,'done','network',wireBytes,wireBytes);\n return response(b,type)\n}")
 p.write_text(s)

def restore(archive,dest,notices):
 require(archive.stat().st_size==SIZE and sha(archive.read_bytes())==DIGEST,'release archive digest')
 with zipfile.ZipFile(archive) as z:
  raw=z.read('RELEASE-MANIFEST.json')
  require(sha(raw)==MANIFEST,'manifest digest')
  f=json.loads(raw)['files']
  require(len(f)==159 and set(z.namelist())==set(f)|{'RELEASE-MANIFEST.json'} and len(z.namelist())==160,'exact member set')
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
   phase_runtime(stage)
   editor_runtime(stage,f)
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
