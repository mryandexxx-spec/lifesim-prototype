"""Deterministic offline candidate; use only exact public B1 GLB. No gameplay changes."""
import struct,json,hashlib,sys,math
from pathlib import Path
SRC='eaf8d0a9ea03719d71ff57a4cb5288ff2cc6bd859ea9591cd66c64b6f21647ac'
def candidate(raw):
 assert hashlib.sha256(raw).hexdigest()==SRC and len(raw)==490752
 magic,version,total,n,jtype=struct.unpack_from('<4sIIII',raw); assert (magic,version,total,jtype)==(b'glTF',2,len(raw),0x4e4f534a)
 j=json.loads(raw[20:20+n]);bn,bt=struct.unpack_from('<II',raw,20+n);assert bt==0x004e4942
 buf=raw[28+n:28+n+bn]
 def read(k,fmt):
  a=j['accessors'][k];v=j['bufferViews'][a['bufferView']];return list(struct.iter_unpack(fmt,buf[v['byteOffset']:v['byteOffset']+v['byteLength']]))
 p=read(0,'<3f');normal=read(1,'<3f');uv=read(2,'<2f');idx=[v[0] for v in read(3,'<H')];assert len(p)==1000 and len(idx)==2136
 par=list(range(len(p)))
 def root(x):
  while par[x]!=x:par[x]=par[par[x]];x=par[x]
  return x
 def union(a,b):par[root(a)]=root(b)
 seen={}
 for i,v in enumerate(p):
  k=tuple(round(x,5) for x in v)
  if k in seen:union(i,seen[k])
  else:seen[k]=i
 for a,b,c in zip(idx[::3],idx[1::3],idx[2::3]):union(a,b);union(a,c)
 groups={}
 for i,v in enumerate(p):groups.setdefault(root(i),[]).append(i)
 assert len(groups)==23
 def bounds(g):return tuple(min(p[i][k] for i in g) for k in range(3)),tuple(max(p[i][k] for i in g) for k in range(3))
 removed=set();labels={};changed=[];p2=list(p);n2=list(normal)
 for g in groups.values():
  lo,hi=bounds(g);x,y,z=lo;X,Y,Z=hi
  spec=None;kind='retain'
  if y>.595 and Y<.620 and Z<-.08:
   kind='remove-front-slat';removed.update(g)
  elif y<.01 and .59<Y<.61 and Z<-.30:
   kind='front-leg-splay'; spec=(.85,1,1,.16/.603, (1 if x>0 else -1)*.067,0,.30)
  elif .50<y<.51 and .59<Y<.61 and z<-.30 and X-x<.12:
   kind='side-apron'; az=(Z-.09)/(Z-z);ay=.05/(Y-y);spec=(1,ay,az,0,0,.46-ay*y,.09-az*z)
  elif .50<y<.52 and .59<Y<.60 and Z<-.35 and X-x>.5:
   kind='front-brace';az=1;ay=.035/(Y-y);spec=(1.10,ay,az,0,0,.46-ay*y,.08-z)
  elif .42<y<.43 and .44<Y<.45 and z<-.30 and X-x<.12:
   kind='side-brace';az=(Z-.055)/(Z-z);spec=(1,1,az,0,0,0,.055-az*z)
  labels[kind]=labels.get(kind,0)+1
  if spec:
   ax,ay,az,sy,tx,ty,tz=spec
   for i in g:
    x,y,z=p[i];p2[i]=(ax*x+tx,ay*y+ty,az*z+sy*y+tz)
    x,y,z=normal[i];nn=(x/ax,(y-sy*z/az)/ay,z/az);ll=math.sqrt(sum(k*k for k in nn));n2[i]=tuple(k/ll for k in nn)
   changed.append((kind,lo,hi))
 assert labels=={'retain':13,'remove-front-slat':3,'front-leg-splay':2,'side-apron':2,'front-brace':1,'side-brace':2},labels
 keep=[i for i in range(len(p)) if i not in removed];remap={v:i for i,v in enumerate(keep)};tri=[]
 for a,b,c in zip(idx[::3],idx[1::3],idx[2::3]):
  if a in removed:assert b in removed and c in removed;continue
  assert b not in removed and c not in removed;tri.extend((remap[a],remap[b],remap[c]))
 streams=[b''.join(struct.pack('<3f',*p2[i]) for i in keep),b''.join(struct.pack('<3f',*n2[i]) for i in keep),b''.join(struct.pack('<2f',*uv[i]) for i in keep),b''.join(struct.pack('<H',i) for i in tri)]
 streams.extend(buf[v['byteOffset']:v['byteOffset']+v['byteLength']] for v in j['bufferViews'][4:])
 out=bytearray()
 for v,stream in zip(j['bufferViews'],streams):
  while len(out)%4:out.append(0)
  v['byteOffset']=len(out);v['byteLength']=len(stream);out.extend(stream)
 while len(out)%4:out.append(0)
 for a in j['accessors'][:3]:a['count']=len(keep)
 j['accessors'][3]['count']=len(tri)
 actual=[v for v in struct.iter_unpack('<3f',streams[0])]
 j['accessors'][0]['min']=[min(v[k] for v in actual) for k in range(3)];j['accessors'][0]['max']=[max(v[k] for v in actual) for k in range(3)]
 j['buffers'][0]['byteLength']=len(out)
 js=json.dumps(j,separators=(',',':'),ensure_ascii=False).encode();js+=b' '*(-len(js)%4)
 data=struct.pack('<4sIIII',b'glTF',2,28+len(js)+len(out),len(js),0x4e4f534a)+js+struct.pack('<II',len(out),0x004e4942)+out
 print('CHAIR_B2_CANDIDATE',len(data),hashlib.sha256(data).hexdigest(),len(keep),len(tri)//3,labels,j['accessors'][0]['min'],j['accessors'][0]['max'],flush=True)
 assert hashlib.sha256(data).hexdigest()=='8abb666d0c17f9e9ffd70507b1d0dca52170706df13c33c84c2b81d01faae39b'
 return data
if __name__=='__main__':
 source,dest=map(Path,sys.argv[1:]);dest.write_bytes(candidate(source.read_bytes()))
