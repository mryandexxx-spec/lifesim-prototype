"""Prepare independent source-part descriptors; no fit or new pair asset.
The retained legacy generator stays a fixed compatibility oracle.
"""
import hashlib,importlib.util,json,pathlib,subprocess,time
P=pathlib.Path
ROOT=P(__file__).resolve().parents[1]
def sha(b):return hashlib.sha256(b).hexdigest()
def need(ok,why):
 if not ok:raise ValueError('wardrobe items '+why)
def encoded(value):return json.dumps(value,separators=(',',':'),ensure_ascii=False).encode()
def load_catalog():
 # The synchronous application catalog is the source of IDs/labels/admission.
 # Import data through Node in the production build, never parse JavaScript text.
 code="const {WARDROBE_CATALOG}=await import(process.argv[1]);process.stdout.write(JSON.stringify(WARDROBE_CATALOG));"
 result=subprocess.run(['node','--input-type=module','-e',code,(ROOT/'src/cas-wardrobe-catalog.mjs').as_uri()],check=True,capture_output=True,text=True)
 catalog=json.loads(result.stdout);need(catalog['schema']==1,'catalog schema')
 return catalog
# This component split is qualified only for the four immutable W04 sources.
# A new standalone source is authored as one whole slot, never cut by position
# or inferred from the size/order of its connected components.
LEGACY_COMPONENT_SOURCES=frozenset(('male_casualsuit02','male_elegantsuit01','female_casualsuit02','female_sportsuit01'))
def source_parts(old,g,entry,name):
 partition=entry.get('partition');declared=entry.get('parts')
 need(isinstance(partition,dict) and partition.get('kind') in ('legacy-components-v1','whole-slot-v1'),'explicit source partition '+name)
 need(isinstance(declared,dict) and declared,'declared source parts '+name)
 meshes=g[0].get('meshes',[])
 need(len(meshes)==1 and len(meshes[0].get('primitives',[]))==1,'one garment source primitive '+name)
 if partition['kind']=='legacy-components-v1':
  need(set(partition)=={'kind'} and name in LEGACY_COMPONENT_SOURCES,'qualified legacy partition '+name)
  need(set(declared)=={'upper','lower'},'legacy source slots '+name)
  rows,idx=old.groups(g)
  parts={'upper':sorted(rows[0]),'lower':sorted(t for row in rows[1:] for t in row)}
 else:
  slot=partition.get('slot')
  need(set(partition)=={'kind','slot'} and slot in ('upper','lower'),'whole source slot '+name)
  need(name not in LEGACY_COMPONENT_SOURCES and set(declared)=={slot},'one authored source slot '+name)
  primitive=meshes[0]['primitives'][0]
  need(primitive.get('mode',4)==4,'whole source triangle mode '+name)
  idx=old.dense(g,primitive['indices'])
  need(len(idx)>0 and len(idx)%3==0,'whole source triangle shape '+name)
  parts={slot:list(range(len(idx)//3))}
 for slot,triangles in parts.items():
  expected=declared[slot]
  need(isinstance(expected,dict) and set(expected)=={'label','triangles'},'source part declaration '+name)
  need(isinstance(expected['label'],str) and bool(expected['label'].strip()),'source part label '+name)
  need(type(expected['triangles']) is int and expected['triangles']>0 and len(triangles)==expected['triangles'],'exact source partition '+name)
 need(sum(map(len,parts.values()))==len(idx)//3,'complete source partition '+name)
 return parts,idx

def source_mask_kept(mask,entry,name,sex,body_sha256,body_triangles):
 need(isinstance(mask,dict) and mask.get('sex')==sex and mask.get('asset')==name,'source mask identity '+name)
 # Three immutable legacy masks predate an explicit body hash. Their exact
 # release receipts and complete canonical triangle identities bind the body.
 # New whole-slot masks must bind the canonical body and neutral source axes.
 if entry['partition']['kind']=='whole-slot-v1':
  need(mask.get('bodySourceSHA256')==body_sha256,'whole source body digest '+name)
  need(mask.get('axes')==[0,0,0],'whole source mask axes '+name)
 elif 'bodySourceSHA256' in mask:need(mask['bodySourceSHA256']==body_sha256,'source body digest '+name)
 visible_parts=mask.get('indices')
 need(isinstance(visible_parts,list) and len(visible_parts)==len(body_triangles),'source mask shape '+name)
 kept=[]
 for visible,full in zip(visible_parts,body_triangles):
  need(isinstance(visible,list) and len(visible)%3==0,'source mask indices '+name)
  need(all(type(i) is int for i in visible),'source mask integer indices '+name)
  triangles={tuple(visible[k:k+3]) for k in range(0,len(visible),3)}
  need(triangles<=set(full),'source mask triangle identity '+name)
  kept.append(triangles)
 return kept

# Preserve already qualified authored skin coverage of an inherited upper.
# The same-family template's upper mask is the maximum hiding envelope.
def inherited_upper_hidden(entry, mask, full_parts, kept_parts, prior):
 policy='template-inherited-upper-v1'
 if entry.get('coveragePolicy') is None and entry.get('templateSource') is None and mask.get('coveragePolicy')!=policy:
  return None
 need(entry.get('coveragePolicy')==policy and mask.get('coveragePolicy')==policy,'explicit inherited coverage policy')
 need(entry.get('partition')=={'kind':'whole-slot-v1','slot':'upper'},'template upper ownership')
 parent_id=entry.get('templateSource')
 need(isinstance(parent_id,str) and parent_id in prior,'previously qualified template')
 parent=prior[parent_id]
 need(all(entry.get(k)==parent.get(k) for k in ('sex','bodyFamily','interface')),'template body family/interface')
 need('upper' in parent.get('items',{}),'template upper item')
 parent_hidden=parent['items']['upper']['hiddenTriangleIds']
 need(len(full_parts)==len(kept_parts)==len(parent_hidden)==len(mask['indices']),'template mask primitive count')
 result=[]
 for full,kept,maximum,visible in zip(full_parts,kept_parts,parent_hidden,mask['indices']):
  expected=[v for t in full if t in kept for v in t]
  need(visible==expected,'canonical visible triangle sequence')
  hidden=[i for i,t in enumerate(full) if t not in kept]
  need(set(hidden)<=set(maximum),'template mask may not expand hiding')
  result.append(hidden)
 return result

def inherited_lower_hidden(entry, mask, full_parts, kept_parts, prior):
 policy='template-inherited-lower-v1'
 need(entry.get('coveragePolicy')==policy and mask.get('coveragePolicy')==policy,'explicit inherited lower coverage policy')
 need(entry.get('partition')=={'kind':'whole-slot-v1','slot':'lower'},'template lower ownership')
 parent_id=entry.get('templateSource')
 need(isinstance(parent_id,str) and entry.get('baseSource')==parent_id and parent_id in prior,'explicit qualified lower base')
 parent=prior[parent_id]
 need(parent.get('partition')=={'kind':'legacy-components-v1'} and 'lower' in parent.get('items',{}),'qualified original lower base')
 need(all(entry.get(k)==parent.get(k) for k in ('sex','bodyFamily','interface')),'lower template body family/interface')
 parent_hidden=parent['items']['lower']['hiddenTriangleIds']
 need(entry['parts']['lower']['triangles']==len(parent['items']['lower']['triangleIds']),'unchanged lower topology count')
 need(len(full_parts)==len(kept_parts)==len(parent_hidden)==len(mask['indices']),'lower mask primitive count')
 result=[]
 for full,kept,maximum,visible in zip(full_parts,kept_parts,parent_hidden,mask['indices']):
  expected=[v for t in full if t in kept for v in t]
  need(visible==expected,'canonical lower visible triangle sequence')
  hidden=[i for i,t in enumerate(full) if t not in kept]
  need(hidden==maximum,'exact original lower hiding')
  result.append(hidden)
 return result

def build(stage):
 start=time.perf_counter();catalog=load_catalog()
 spec=importlib.util.spec_from_file_location('legacy_wardrobe_oracle',P(__file__).with_name('cas-wardrobe-derive.py'));old=importlib.util.module_from_spec(spec);spec.loader.exec_module(old)
 inputs={}
 def checked(path,expected):
  raw=(stage/path).read_bytes();receipt={'bytes':len(raw),'sha256':sha(raw)}
  need(receipt=={k:expected[k] for k in ('bytes','sha256')},'input digest '+path);inputs[path]=receipt
  return raw
 released=(stage/'RELEASE-MANIFEST.json').read_bytes()
 need(sha(released)=='3b4fe93dd8325b7c25c0b2340b522f63a841d3d9661f53e63a4894ba3b5752e3','runtime manifest')
 runtime=json.loads(released)['files']
 def original(path):return checked(path,runtime[path])
 rig=json.loads(original('i2/rig.json'))
 def frame(g):
  j=g[0];need(len(j['skins'])==1,'one source skin');skin=j['skins'][0]
  labels=[j['nodes'][i]['name'] for i in skin['joints']]
  need(len(labels)==104 and len(set(labels))==104 and set(labels)==set(rig['labels']),'joint identities')
  keys=('matrix','translation','rotation','scale')
  transforms=lambda ids:[{k:j['nodes'][i][k] for k in keys if k in j['nodes'][i]} for i in ids]
  nodes=[i for i,n in enumerate(j['nodes']) if n.get('mesh')==0]
  need(len(nodes)==1 and transforms(nodes)==[{}],'canonical mesh coordinate frame')
  bind=list(old.dense(g,skin['inverseBindMatrices']));need(len(bind)==104*16,'bind shape')
  return {'jointNames':labels,'inverseBindMatrices':bind,'jointFrames':transforms(skin['joints']),'meshFrames':transforms(nodes)}
 families={};sources={};item_count=0;coverage_computations=0
 for sex in ('male','female'):
  body_path='i2/'+sex+'-d1.glb';lattice_path='i2/'+sex+'-c.glb'
  body=old.parse(original(body_path));lattice=old.parse(original(lattice_path))
  bp=body[0]['meshes'][0]['primitives'];lm=lattice[0]['meshes'][0]
  grids=['grid_111']+[n for n in lm['extras']['targetNames'] if n.startswith('grid_')];need(len(grids)==27,'body grid')
  grid_names=[n for n in grids if n!='grid_111']
  family={'bodyFamily':'cas-i2-'+sex+'-v1','body':{'path':body_path,**inputs[body_path]},'lattice':{'path':lattice_path,**inputs[lattice_path]},'rig':{'path':'i2/rig.json',**inputs['i2/rig.json']},'bodyFrame':frame(body),'morphNames':grid_names}
  body_parts=[]
  for pi,p in enumerate(bp):
   idx=old.dense(body,p['indices']);full=[tuple(idx[k:k+3]) for k in range(0,len(idx),3)]
   need(len(set(full))==len(full),'unique body triangle IDs')
   ys=old.dense(body,p['attributes']['POSITION'])[1::3];lp=lm['primitives'][pi];y={'grid_111':ys}
   for k in grids[1:]:
    d=old.dense(lattice,lp['targets'][lm['extras']['targetNames'].index(k)]['POSITION'])[1::3];need(len(d)==len(ys),'body target count')
    y[k]=tuple(a+b for a,b in zip(ys,d))
   body_parts.append((full,y))
  family['bodyTriangleCounts']=[len(full) for full,y in body_parts]
  for name,entry in catalog['sources'].items():
   if entry['sex']!=sex:continue
   need(entry['bodyFamily']==family['bodyFamily'] and entry['interface']=='waist-v1','source contract '+name)
   raw=checked(entry['garment']['path'],entry['garment']);g=old.parse(raw)
   mask=json.loads(checked(entry['coverage']['path'],entry['coverage']))
   parts,idx=source_parts(old,g,entry,name)
   kept_parts=source_mask_kept(mask,entry,name,sex,inputs[body_path]['sha256'],[full for full,y in body_parts])
   need(g[0]['meshes'][0]['extras']['targetNames']==grid_names,'same ordered morph grid '+name)
   current_frame=frame(g)
   if 'garmentFrame' not in family:family['garmentFrame']=current_frame
   need(current_frame==family['garmentFrame'],'same source bind/rest frame '+name)
   lower_policy=entry.get('coveragePolicy')=='template-inherited-lower-v1'
   need('baseSource' not in entry or lower_policy,'lower base requires exact inherited lower policy')
   inherited=(inherited_lower_hidden if lower_policy else inherited_upper_hidden)(entry,mask,[full for full,y in body_parts],kept_parts,sources)
   bounds={slot:old.y_bounds(g,part,idx) for slot,part in parts.items()};items={}
   for slot,triangles in parts.items():
    hidden=[]
    for pi,(full,y) in enumerate(body_parts):
     kept=kept_parts[pi]
     chosen=bounds[slot];other=bounds.get('lower' if slot=='upper' else 'upper')
     def exclusively(tri):
      for k in grids:
       z=[y[k][i] for i in tri];lo,hi=min(z),max(z);c0,c1=chosen[k]
       if lo<c0 or hi>c1:return False
       # Identical legacy predicate: ambiguous waist triangles stay visible.
       if other is not None:
        o0,o1=other[k]
        if not (hi<o0 or lo>o1):return False
      return True
     # The whole-slot Y envelope can only narrow the authored source mask.
     # It adds no hidden body triangle and does not qualify visual fit.
     hidden.append(inherited[pi] if inherited is not None else [i for i,t in enumerate(full) if t not in kept and exclusively(t)])
    item={'slot':slot,'source':name,'bodyFamily':entry['bodyFamily'],'interface':entry['interface'],'triangleIds':triangles,'hiddenTriangleIds':hidden}
    item['fingerprint']=sha(encoded(item))
    items[slot]=item;item_count+=1;coverage_computations+=1
   sources[name]={**entry,'bodySourceSHA256':inputs[body_path]['sha256'],'coverageTemplate':{k:v for k,v in mask.items() if k!='indices'},'sourceTriangleCount':len(idx)//3,'items':items}
  families[sex]=family
 footwear=json.loads((ROOT/'assets/cas-footwear-v1/manifest.json').read_text())['files']
 footwear_inputs={}
 for sex,choices in {'male':['sneakers'],'female':['mary_jane','ballet']}.items():
  footwear_inputs[sex]={}
  for name in choices:
   paths=['footwear/'+sex+'_'+name+suffix for suffix in ('.glb','-coverage.json')]
   for path in paths:checked(path,footwear[path])
   footwear_inputs[sex][name]=[{'path':path,**inputs[path]} for path in paths]
 implementation={}
 for name,path in [('composer',ROOT/'scripts/cas-wardrobe-compose.mjs'),('descriptors',P(__file__)),('body',stage/'editor-configure-avatar.mjs'),('footwear',stage/'footwear-compose.mjs')]:
  raw=path.read_bytes();implementation[name]={'bytes':len(raw),'sha256':sha(raw)}
 version=sha(encoded(implementation))
 manifest={'schema':1,'compositionVersion':version,'implementation':implementation,'families':families,'sources':sources,'holds':catalog['holds'],'legacyMixes':catalog['legacyMixes'],'footwearInputs':footwear_inputs}
 raw=encoded(manifest);need(item_count==sum(len(e['parts']) for e in catalog['sources'].values()),'one descriptor per item')
 need(len(raw)<2*1024*1024,'descriptor budget')
 path='wardrobe-items.json';(stage/path).write_bytes(raw)
 asset={path:{'bytes':len(raw),'sha256':sha(raw)}}
 metrics={'schema':1,'descriptor':{'path':path,**asset[path]},'items':item_count,'coveragePreparations':coverage_computations,'sources':len(sources),'newPairAssets':0,'inputReceipts':inputs,'implementation':implementation}
 (stage/'wardrobe-items-build.json').write_bytes(encoded(metrics)+b'\n')
 print('CAS_WARDROBE_ITEMS',json.dumps({'items':item_count,'descriptorBytes':len(raw),'newPairAssets':0,'preparationSeconds':round(time.perf_counter()-start,6)},separators=(',',':')),flush=True)
 return asset
