"""Lossless original-triangle garment extraction from the public, pinned runtime.
Only index accessors change; original POSITION/NORMAL/UV/skin/morph/texture bytes remain.
Not a production mask, fit or compatibility approval.
"""
import copy, hashlib, json, pathlib, struct, sys, zipfile
P=pathlib.Path
sha=lambda b:hashlib.sha256(b).hexdigest()
archive,report_path,out=map(P,sys.argv[1:])
assert sha(archive.read_bytes())=='26ac90b30c690e31baf1dcf2b252d19b1527c99fbf9f8a479beb2ae3e8d8c5e8'
report=json.loads(report_path.read_text())
# Exact identified components; not a Y-plane cut. Accessory on female casual
# tentatively belongs to shorts (separate waistband detail); review actual image.
parts={
 'male_casualsuit02':{'upper':([0],2408),'lower':([1],1712)},
 'female_casualsuit02':{'upper':([0],2524),'lower':([1,2],2964)},
 'female_sportsuit01':{'upper':([0],1724),'lower':([1],1712)}
}
def read(raw):
 n=struct.unpack_from('<I',raw,12)[0]
 assert struct.unpack_from('<5I',raw)==(0x46546c67,2,len(raw),n,0x4e4f534a)
 m,t=struct.unpack_from('<2I',raw,20+n);assert t==0x004e4942 and 28+n+m==len(raw)
 return json.loads(raw[20:20+n]),raw[28+n:]
def pack(j,b):
 s=json.dumps(j,separators=(',',':'),ensure_ascii=False).encode();s+=b' '*((-len(s))%4);b+=b'\0'*((-len(b))%4)
 return struct.pack('<5I',0x46546c67,2,28+len(s)+len(b),len(s),0x4e4f534a)+s+struct.pack('<2I',len(b),0x004e4942)+b
def indices(j,b,p):
 a=j['accessors'][p['indices']];v=j['bufferViews'][a['bufferView']];code={5121:'B',5123:'H',5125:'I'}[a['componentType']]
 assert a['type']=='SCALAR' and not a.get('sparse') and not v.get('byteStride') and v.get('buffer',0)==0
 off=v.get('byteOffset',0)+a.get('byteOffset',0)
 return struct.unpack_from('<'+code*a['count'],b,off)
def extract(raw,tri_ids):
 j,b=read(raw);candidate=copy.deepcopy(j);data=bytearray(b);expected={}
 assert len(j['meshes'])==1 and len(j['skins'])==1 and len(j['skins'][0]['joints'])==104 and len(j['meshes'][0]['extras']['targetNames'])==26
 old=j['meshes'][0]['primitives'];new=candidate['meshes'][0]['primitives']
 for pi,p in enumerate(new):
  full=indices(j,b,old[pi]);chosen=sorted(t for n,t in tri_ids if n==pi);assert chosen and len(set(chosen))==len(chosen) and chosen[-1]<len(full)//3
  seq=tuple(i for t in chosen for i in full[t*3:t*3+3]);expected[pi]=seq
  data.extend(b'\0'*((-len(data))%4));off=len(data);block=struct.pack('<'+'I'*len(seq),*seq);data.extend(block)
  v=len(candidate['bufferViews']);candidate['bufferViews'].append({'buffer':0,'byteOffset':off,'byteLength':len(block),'target':34963})
  p['indices']=len(candidate['accessors']);candidate['accessors'].append({'bufferView':v,'componentType':5125,'count':len(seq),'type':'SCALAR','min':[min(seq)],'max':[max(seq)]})
 candidate['buffers'][0]['byteLength']=len(data)
 raw2=pack(candidate,bytes(data));k,c=read(raw2)
 assert c[:len(b)]==b and k['accessors'][:len(j['accessors'])]==j['accessors'] and k['bufferViews'][:len(j['bufferViews'])]==j['bufferViews']
 for pi,p in enumerate(k['meshes'][0]['primitives']):
  assert indices(k,c,p)==expected[pi]
  assert {x:v for x,v in p.items() if x!='indices'}=={x:v for x,v in old[pi].items() if x!='indices'}
 # Verify every original GLTF field except the index additions is exactly unchanged.
 k['accessors']=k['accessors'][:len(j['accessors'])];k['bufferViews']=k['bufferViews'][:len(j['bufferViews'])];k['buffers']=copy.deepcopy(j['buffers'])
 for pi,p in enumerate(k['meshes'][0]['primitives']):p['indices']=old[pi]['indices']
 assert k==j
 return raw2
out.mkdir(parents=True,exist_ok=True)
manifest={'version':1,'productionReady':False,'sourceArchiveSHA256':sha(archive.read_bytes()),'assets':{}}
with zipfile.ZipFile(archive) as z:
 for name,slots in parts.items():
  r=report[name];raw=z.read(r['source']);assert sha(raw)==r['sha256']
  assert r['joints']==104 and len(r['targets'])==26
  components=r['positionComponents'];assigned=set();rows={}
  for slot,(ids,expected_count) in slots.items():
   triangles=[tuple(t) for i in ids for t in components[i]['triangles']]
   assert len(triangles)==expected_count and len(set(triangles))==expected_count and not assigned.intersection(triangles)
   assigned.update(triangles)
   derived=extract(raw,triangles);fn=name+'-'+slot+'.glb';(out/fn).write_bytes(derived)
   rows[slot]={'source':r['source'],'sourceSHA256':r['sha256'],'file':fn,'sha256':sha(derived),'bytes':len(derived),'triangles':len(triangles),'components':ids,'sourceTriangleIDs':sorted(triangles),'joints':104,'morphs':26}
   print('WARDROBE_PART',name,slot,len(triangles),len(derived),sha(derived),flush=True)
  j,b=read(raw);all_tri={(i,n) for i,p in enumerate(j['meshes'][0]['primitives']) for n in range(len(indices(j,b,p))//3)}
  assert assigned==all_tri
  manifest['assets'][name]=rows
 (out/'manifest.json').write_text(json.dumps(manifest,separators=(',',':')))
print('WARDROBE_PARTS_COMPLETE',sum(len(v) for v in manifest['assets'].values()),'exact source triangle partition, unchanged geometry/weights/morphs/materials; fit and mask OPEN',flush=True)
