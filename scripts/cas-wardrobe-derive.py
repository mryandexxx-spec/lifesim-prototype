"""Candidate mixed wardrobe: extract authored islands and conservative source-only masks.
No new geometry, weights, fitting, or mask expansion. Keep same-source pairs on the original outfit.
"""
import copy,hashlib,json,math,pathlib,struct
P=pathlib.Path
sha=lambda b:hashlib.sha256(b).hexdigest()
SOURCE={
 'male_casualsuit02':('886282b3d53bdad5eb781e6ca59148f5a37c6fbf41977b44bed06120fb52fdcf',(2408,1712)),
 'male_elegantsuit01':('a5f4840fd8cc2e251826a3f28a3bb0c316eac0e9a010cf14877512c88250f18f',(12330,2626)),
 'female_casualsuit02':('c1d8af4ae7b06a0ce0e8cb338733aa955d9f0fd118f48ba9eedc15aa0213cfb8',(2524,2964)),
 'female_sportsuit01':('eff0b093a1e5fae594320234fd6db5aeb292c3ec88747d60a0bb4d08824f0271',(1724,1712))
}
def need(x,m):
 if not x:raise ValueError('wardrobe '+m)
def parse(raw):
 n=struct.unpack_from('<I',raw,12)[0];need(struct.unpack_from('<5I',raw)==(0x46546c67,2,len(raw),n,0x4e4f534a),'GLB')
 m,tag=struct.unpack_from('<2I',raw,20+n);need(tag==0x004e4942 and 28+n+m==len(raw),'BIN')
 return json.loads(raw[20:20+n]),raw[28+n:]
def pack(j,b):
 j['buffers'][0]['byteLength']=len(b)
 t=json.dumps(j,separators=(',',':'),ensure_ascii=False).encode();t+=b' '*((-len(t))%4);b+=b'\0'*((-len(b))%4)
 return struct.pack('<5I',0x46546c67,2,28+len(t)+len(b),len(t),0x4e4f534a)+t+struct.pack('<2I',len(b),0x004e4942)+b
def dense(g,i):
 j,b=g;a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];code={5121:'B',5123:'H',5125:'I',5126:'f'}[a['componentType']];n={'SCALAR':1,'VEC3':3,'MAT4':16}[a['type']]
 need(not a.get('sparse') and not a.get('normalized') and not v.get('byteStride') and v.get('buffer',0)==0,'dense')
 off=v.get('byteOffset',0)+a.get('byteOffset',0)
 return struct.unpack_from('<'+code*(a['count']*n),b,off)
def groups(g):
 j,b=g;m=j['meshes'][0];need(len(m['primitives'])==1,'one source primitive')
 p=m['primitives'][0];pos=dense(g,p['attributes']['POSITION']);idx=dense(g,p['indices'])
 need(len(pos)%3==0 and len(idx)%3==0,'source shape')
 parents=list(range(len(pos)//3))
 def root(i):
  while parents[i]!=i:parents[i]=parents[parents[i]];i=parents[i]
  return i
 def join(a,b):
  a,b=root(a),root(b)
  if a!=b:parents[max(a,b)]=min(a,b)
 seen={}
 for i in range(len(parents)):
  v=tuple(round(x,6) for x in pos[3*i:3*i+3])
  if v in seen:join(i,seen[v])
  else:seen[v]=i
 for i in range(0,len(idx),3):join(idx[i],idx[i+1]);join(idx[i],idx[i+2])
 rows={}
 for i in range(0,len(idx),3):rows.setdefault(root(idx[i]),[]).append(i//3)
 def sortkey(row):
  vs={idx[3*t+k] for t in row for k in range(3)};return (-len(row),[round(min(pos[3*i+k] for i in vs),6) for k in range(3)])
 rows=sorted(rows.values(),key=sortkey)
 return rows,idx
def y_bounds(g,triangles,idx):
 j,b=g;m=j['meshes'][0];p=m['primitives'][0];pos=dense(g,p['attributes']['POSITION'])[1::3]
 vertices={idx[3*t+k] for t in triangles for k in range(3)}
 out={'grid_111':(min(pos[i] for i in vertices),max(pos[i] for i in vertices))}
 for name,t in zip(m['extras']['targetNames'],p['targets']):
  delta=dense(g,t['POSITION'])[1::3];need(len(delta)==len(pos),'garment lattice')
  ys=[pos[i]+delta[i] for i in vertices];out[name]=(min(ys),max(ys))
 need(len(out)==27,'grid')
 return out
def add_indices(j,data,p,idx):
 data.extend(b'\0'*((-len(data))%4));off=len(data);block=struct.pack('<'+'I'*len(idx),*idx);data.extend(block)
 v=len(j['bufferViews']);j['bufferViews'].append({'buffer':0,'byteOffset':off,'byteLength':len(block),'target':34963})
 p['indices']=len(j['accessors']);j['accessors'].append({'bufferView':v,'componentType':5125,'count':len(idx),'type':'SCALAR','min':[min(idx)],'max':[max(idx)]})
def walk(o,key,f):
 if isinstance(o,list):
  for v in o:walk(v,key,f)
 elif isinstance(o,dict):
  for k,v in o.items():
   if k==key:o[k]=f(v)
   else:walk(v,key,f)
def merged(a,b,au,bl,name):
 j=copy.deepcopy(a[0]);g=b[0];data=bytearray(a[1]);m=j['meshes'][0];gm=g['meshes'][0]
 names=lambda q:[q['nodes'][i]['name'] for i in q['skins'][0]['joints']]
 need(len(names(j))==104 and names(j)==names(g),'shared ordered joints')
 need(m['extras']['targetNames']==gm['extras']['targetNames'] and len(m['extras']['targetNames'])==26,'same grid order')
 need(not j.get('extensionsRequired') and not g.get('extensionsRequired'),'required extension')
 j['extensionsUsed']=sorted(set(j.get('extensionsUsed',[])+g.get('extensionsUsed',[])))
 p=m['primitives'][0];add_indices(j,data,p,au)
 data.extend(b'\0'*((-len(data))%4));start=len(data);data.extend(b[1])
 offsets={k:len(j.setdefault(k,[])) for k in ['bufferViews','accessors','images','samplers','textures','materials']}
 for v in copy.deepcopy(g['bufferViews']):
  need(v.get('buffer',0)==0,'source buffer');v['byteOffset']=start+v.get('byteOffset',0);j['bufferViews'].append(v)
 for v in copy.deepcopy(g['accessors']):walk(v,'bufferView',lambda i:i+offsets['bufferViews']);j['accessors'].append(v)
 for v in copy.deepcopy(g.get('images',[])):v['bufferView']+=offsets['bufferViews'];j['images'].append(v)
 j['samplers'].extend(copy.deepcopy(g.get('samplers',[])))
 for t in copy.deepcopy(g.get('textures',[])):
  t['source']+=offsets['images']
  if 'sampler' in t:t['sampler']+=offsets['samplers']
  j['textures'].append(t)
 for v in copy.deepcopy(g['materials']):walk(v,'index',lambda i:i+offsets['textures']);j['materials'].append(v)
 p=copy.deepcopy(gm['primitives'][0])
 for attrs in [p['attributes'],*p['targets']]:
  for k in attrs:attrs[k]+=offsets['accessors']
 p['material']+=offsets['materials'];add_indices(j,data,p,bl);m['primitives'].append(p);m['name']=name
 need(all(j['materials'][p['material']].get('alphaMode','OPAQUE')=='OPAQUE' for p in m['primitives']),'opaque')
 raw=pack(j,bytes(data));out=parse(raw);need(dense(out,m['primitives'][0]['indices'])==tuple(au) and dense(out,m['primitives'][1]['indices'])==tuple(bl),'exact triangle subset')
 return raw
def exact_male_bind(a,b):
 # Both pinned sources use the same neutral male rig; refuse a new bind.
 aj,bj=a[0],b[0];askin,bskin=aj['skins'][0],bj['skins'][0]
 need(dense(a,askin['inverseBindMatrices'])==dense(b,bskin['inverseBindMatrices']),'male exact inverse bind matrices')
 keys=('matrix','translation','rotation','scale')
 transforms=lambda j,ids:[{k:j['nodes'][i][k] for k in keys if k in j['nodes'][i]} for i in ids]
 need(transforms(aj,askin['joints'])==transforms(bj,bskin['joints']),'male exact joint transforms')
 meshes=lambda j:[i for i,n in enumerate(j['nodes']) if n.get('mesh')==0]
 am,bm=meshes(aj),meshes(bj);need(len(am)==len(bm)==1,'one garment node')
 need(transforms(aj,am)==transforms(bj,bm),'male exact garment transform')
 print('CAS_WARDROBE_BIND_EXACT',104,flush=True)
def build_sex(stage,sex):
 i2=stage/'i2';sources={};bounds={};parts={};masks={}
 for name,(expected,counts) in SOURCE.items():
  if not name.startswith(sex+'_'):continue
  raw=(i2/(name+'-opaque.glb')).read_bytes();need(sha(raw)==expected,'source hash '+name)
  g=parse(raw);rows,idx=groups(g);u=rows[0];l=[t for row in rows[1:] for t in row]
  need((len(u),len(l))==counts and len(u)+len(l)==len(idx)//3,'exact source partition')
  parts[name]=[tuple(idx[3*t+k] for t in sorted(part) for k in range(3)) for part in [u,l]]
  bounds[name]=[y_bounds(g,part,idx) for part in [u,l]];sources[name]=g;masks[name]=json.loads((i2/(name+'-coverage.json')).read_text())
 body=parse((i2/(sex+'-d1.glb')).read_bytes());lattice=parse((i2/(sex+'-c.glb')).read_bytes());bp=body[0]['meshes'][0]['primitives'];lm=lattice[0]['meshes'][0];grids=['grid_111']+[n for n in lm['extras']['targetNames'] if n.startswith('grid_')];need(len(grids)==27,'body grid')
 result={}
 for upper,lower,name in ([('female_sportsuit01','female_casualsuit02','female_mix_sport_casual')] if sex=='female' else [('male_elegantsuit01','male_casualsuit02','male_mix_elegant_casual'),('male_casualsuit02','male_elegantsuit01','male_mix_casual_elegant')]):
  if sex=='male':exact_male_bind(sources[upper],sources[lower])
  kept=[];counts=[]
  for pi,p in enumerate(bp):
   idx=dense(body,p['indices']);full=[tuple(idx[k:k+3]) for k in range(0,len(idx),3)];need(len(set(full))==len(full),'unique body triangle IDs')
   def triangles(a):return {tuple(a[k:k+3]) for k in range(0,len(a),3)}
   original=set(full);ka=triangles(masks[upper]['indices'][pi]);kb=triangles(masks[lower]['indices'][pi]);need(ka<=original and kb<=original,'source mask identities')
   ys=dense(body,p['attributes']['POSITION'])[1::3];lp=lm['primitives'][pi];y={'grid_111':ys}
   for k in grids[1:]:
    d=dense(lattice,lp['targets'][lm['extras']['targetNames'].index(k)]['POSITION'])[1::3];need(len(d)==len(ys),'body target count');y[k]=tuple(a+b for a,b in zip(ys,d))
   def exclusively(tri,source,slot):
    chosen,other=bounds[source][slot],bounds[source][1-slot]
    for k in grids:
     z=[y[k][i] for i in tri];lo,hi=min(z),max(z);c0,c1=chosen[k];o0,o1=other[k]
     # Never hide an ambiguous triangle around the waist. Only reuse
     # source-hidden triangles entirely in this part and outside its partner
     # at every lattice node. Linear interpolation preserves strict ordering.
     if lo<c0 or hi>c1 or not (hi<o0 or lo>o1):return False
    return True
   ha={t for t in original-ka if exclusively(t,upper,0)};hb={t for t in original-kb if exclusively(t,lower,1)}
   removed=ha|hb;need(removed<original,'nonempty retained body')
   kept.append([v for t in full if t not in removed for v in t]);counts.append({'full':len(full),'upperHidden':len(ha),'lowerHidden':len(hb),'kept':len(full)-len(removed)})
  raw=merged(sources[upper],sources[lower],parts[upper][0],parts[lower][1],name);mask={**masks[lower],'asset':name,'indices':kept}
  for suffix,data in [('-opaque.glb',raw),('-coverage.json',json.dumps(mask,separators=(',',':')).encode())]:
   path='i2/'+name+suffix;(stage/path).write_bytes(data);result[path]={'bytes':len(data),'sha256':sha(data)}
  print('CAS_WARDROBE_MIX',name,json.dumps(counts,separators=(',',':')),len(raw),flush=True)
 return result


def build(stage):
 female=build_sex(stage,'female')
 need(female=={'i2/female_mix_sport_casual-opaque.glb':{'bytes':5872020,'sha256':'3288897a3be15d5b5757816ff00ef0180eff6ada3350e7df9fab9c738928e979'},'i2/female_mix_sport_casual-coverage.json':{'bytes':407537,'sha256':'de03c60e04760976ed669eb082481c395de54deabc953e356de279728811b2c7'}},'published female byte parity')
 male=build_sex(stage,'male')
 published={'i2/male_mix_elegant_casual-opaque.glb':{'bytes':9714176,'sha256':'e03a9ae105f53de010e8ec2ef387547c1983073228d093a40da0c74858c8a4e3'},'i2/male_mix_elegant_casual-coverage.json':{'bytes':338804,'sha256':'fad2a01b8d89165add1c926b9eef1d741ce3a293136f24563c11d325f655a22c'}}
 need(all(male.get(n)==m for n,m in published.items()),'published male byte parity')
 return {**female,**male}
