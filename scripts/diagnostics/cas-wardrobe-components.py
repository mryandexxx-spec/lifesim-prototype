"""Read-only inventory of existing released outfit geometry. No mesh/weight/mask edits."""
import hashlib, json, pathlib, struct, sys, zipfile, math
P=pathlib.Path
SHA='26ac90b30c690e31baf1dcf2b252d19b1527c99fbf9f8a479beb2ae3e8d8c5e8'
MANIFEST='3b4fe93dd8325b7c25c0b2340b522f63a841d3d9661f53e63a4894ba3b5752e3'
OUTFITS=('male_casualsuit02','male_worksuit01','female_casualsuit02','female_sportsuit01')
sha=lambda b:hashlib.sha256(b).hexdigest()
def check(v,m):
 if not v:raise ValueError(m)
def parse(b):
 magic,version,total,n,tag=struct.unpack_from('<5I',b)
 check((magic,version,total,tag)==(0x46546c67,2,len(b),0x4e4f534a),'GLB header')
 length,kind=struct.unpack_from('<2I',b,20+n)
 check(kind==0x004e4942 and 28+n+length==len(b),'GLB binary')
 return json.loads(b[20:20+n]),memoryview(b)[28+n:]
def accessor(j,b,i,typ):
 a=j['accessors'][i];v=j['bufferViews'][a['bufferView']]
 check(a['type']==typ and not a.get('sparse') and not a.get('normalized') and v.get('buffer',0)==0,'dense accessor')
 code={5121:'B',5123:'H',5125:'I',5126:'f'}[a['componentType']]
 fmt='<'+code*({'SCALAR':1,'VEC3':3}[typ]);size=struct.calcsize(fmt)
 step=v.get('byteStride',size);start=v.get('byteOffset',0)+a.get('byteOffset',0)
 check(start+(a['count']-1)*step+size<=len(b),'accessor bounds')
 return [struct.unpack_from(fmt,b,start+k*step) for k in range(a['count'])]
def components(positions,triangles,weld):
 parent=list(range(len(positions)))
 def root(a):
  while a!=parent[a]:
   parent[a]=parent[parent[a]];a=parent[a]
  return a
 def join(a,b):
  a,b=root(a),root(b)
  if a!=b:parent[max(a,b)]=min(a,b)
 if weld:
  seen={}
  for i,p in enumerate(positions):
   key=tuple(round(x,6) for x in p)
   if key in seen:join(i,seen[key])
   else:seen[key]=i
 for _,_,t in triangles:join(t[0],t[1]);join(t[0],t[2])
 groups={}
 for pi,ti,t in triangles:
  k=root(t[0]);g=groups.setdefault(k,{'vertices':set(),'triangles':[]})
  g['vertices'].update(t);g['triangles'].append([pi,ti])
 rows=[]
 for g in groups.values():
  ps=[positions[i] for i in g['vertices']]
  rows.append({'vertexCount':len(ps),'triangleCount':len(g['triangles']),'min':[round(min(p[i] for p in ps),6) for i in range(3)],'max':[round(max(p[i] for p in ps),6) for i in range(3)],'triangles':g['triangles']})
 rows.sort(key=lambda r:(-r['triangleCount'],r['min']))
 check(sum(r['triangleCount'] for r in rows)==len(triangles),'triangle partition')
 return rows
def audit(j,b):
 check(len(j['meshes'])==1 and len(j['skins'])==1,'one source garment')
 m=j['meshes'][0];positions=[];triangles=[];accessors={};primitive_meta=[]
 for pi,p in enumerate(m['primitives']):
  check(p.get('mode',4)==4,'triangles only')
  ai=p['attributes']['POSITION']
  if ai not in accessors:
   accessors[ai]=len(positions);positions+=accessor(j,b,ai,'VEC3')
  o=accessors[ai];idx=[x[0] for x in accessor(j,b,p['indices'],'SCALAR')]
  check(len(idx)%3==0 and all(0<=i<j['accessors'][ai]['count'] for i in idx),'indices')
  triangles.extend((pi,k//3,tuple(o+i for i in idx[k:k+3])) for k in range(0,len(idx),3))
  primitive_meta.append({'primitive':pi,'material':p.get('material'),'triangles':len(idx)//3,'targets':len(p.get('targets',[]))})
 check(all(math.isfinite(x) for p in positions for x in p),'finite positions')
 return {'mesh':m['name'],'joints':len(j['skins'][0]['joints']),'targets':m.get('extras',{}).get('targetNames',[]),'primitives':primitive_meta,'triangleCount':len(triangles),'indexComponents':components(positions,triangles,False),'positionComponents':components(positions,triangles,True)}
def selftest():
 p=[(0,0,0),(1,0,0),(0,1,0),(0,0,0),(0,1,0),(-1,0,0),(5,5,5),(6,5,5),(5,6,5)]
 t=[(0,0,(0,1,2)),(1,0,(3,4,5)),(1,1,(6,7,8))]
 check([r['triangleCount'] for r in components(p,t,False)]==[1,1,1],'raw test')
 check([r['triangleCount'] for r in components(p,t,True)]==[2,1],'welded test')
selftest()
archive=P(sys.argv[1]);out=P(sys.argv[2]);check(archive.stat().st_size==210146691 and sha(archive.read_bytes())==SHA,'pinned runtime archive')
report={}
with zipfile.ZipFile(archive) as z:
 raw=z.read('RELEASE-MANIFEST.json');check(sha(raw)==MANIFEST,'manifest');files=json.loads(raw)['files']
 for name in OUTFITS:
  matches=[n for n in files if n.endswith('/'+name+'-opaque.glb')]
  check(len(matches)==1,'exact source '+name+' '+str(matches))
  n=matches[0];b=z.read(n);meta=files[n];check(len(b)==meta['bytes'] and sha(b)==meta['sha256'],'asset integrity')
  j,bin=parse(b);r=audit(j,bin);r['source']=n;r['sha256']=sha(b);report[name]=r
  summary={k:v for k,v in r.items() if not k.endswith('Components')}
  for k in ['indexComponents','positionComponents']:
   summary[k]={'count':len(r[k]),'largest':[{a:b for a,b in c.items() if a!='triangles'} for c in r[k][:18]]}
  print('WARDROBE_COMPONENTS',name,json.dumps(summary,separators=(',',':')),flush=True)
out.parent.mkdir(parents=True,exist_ok=True);out.write_text(json.dumps(report,separators=(',',':')))
print('WARDROBE_COMPONENTS_COMPLETE',len(report),'READ_ONLY',flush=True)
