"""Install the pinned footwear runtime and share composition across editor/WORLD."""
import pathlib,json,hashlib,urllib.request,zipfile,io
ROOT=pathlib.Path(__file__).resolve().parents[1]
URL='https://github.com/mryandexxx-spec/lifesim-prototype/releases/download/cas-footwear-v1/lifesim-cas-footwear-v1.zip'
DIGEST='f756cfc011beb0d9fe1a6a6a5a9536e513e6e28e894b6840300e1dc1a964041e'
def patch(text,old,new):
 if text.count(old)!=1:raise ValueError('footwear patch anchor '+old)
 return text.replace(old,new,1)
def install(stage,archive=None):
 manifest=json.loads((ROOT/'assets/cas-footwear-v1/manifest.json').read_text())
 raw=pathlib.Path(archive).read_bytes() if archive else urllib.request.urlopen(URL,timeout=120).read()
 if hashlib.sha256(raw).hexdigest()!=DIGEST:raise ValueError('footwear archive hash')
 with zipfile.ZipFile(io.BytesIO(raw)) as z:
  if len(z.namelist())!=len(manifest['files']) or set(z.namelist())!=set(manifest['files']):raise ValueError('footwear inventory')
  for n,m in manifest['files'].items():
   if pathlib.PurePosixPath(n).is_absolute() or '..' in pathlib.PurePosixPath(n).parts or '\\' in n or not n.startswith(('footwear/','licenses/')):raise ValueError('unsafe footwear path')
   b=z.read(n)
   if len(b)!=m['bytes'] or hashlib.sha256(b).hexdigest()!=m['sha256']:raise ValueError('footwear file '+n)
   p=stage/n;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(b)
 # Add immutable verified inputs to the existing SHA-aware transport.
 cache=stage/'editor-verified-cache.mjs';s=cache.read_text()
 # The shared cache has a literal table with all existing assets.
 anchor='export async function fetchOriginal('
 additions={n:m for n,m in manifest['files'].items() if n.endswith(('.glb','.json'))}
 s=patch(s,anchor,'Object.assign(assets,'+json.dumps(additions,separators=(',',':'))+');\n'+anchor)
 cache.write_text(s)
 (stage/'footwear-compose.mjs').write_bytes((ROOT/'scripts/cas-footwear-compose.mjs').read_bytes())
 worker=stage/'editor-body-worker.mjs';s=worker.read_text()
 s="import {composeFootwear} from './footwear-compose.mjs?v=shoes1';\n"+s
 s=patch(s,'data:{id,sex,axes,outfit}','data:{id,sex,axes,outfit,footwear=null}')
 s=patch(s,"  const w=weights(axes);","  const choices={female:['mary_jane','ballet'],male:['sneakers']};\n  if(footwear!==null&&!choices[sex].includes(footwear))throw Error('unsupported footwear');\n  const w=weights(axes);")
 s=patch(s,"const key='composed-mob2-'+sex+'-'+outfit+'-'+(isRef?'reference':'latest')","const key='composed-shoes1-'+sex+'-'+outfit+'-'+(footwear??'barefoot')+'-'+(isRef?'reference':'latest')")
 s=patch(s,'prebuiltPath=bodyIndex.prebuilt[JSON.stringify([sex,outfit,axes])]','prebuiltPath=footwear?null:bodyIndex.prebuilt[JSON.stringify([sex,outfit,axes])]')
 s=patch(s,'bytes=configure({body,lattice,garment,coverage,rig,sex,axes});',"const inputs={body,lattice,garment,coverage,rig,sex,axes};\n   if(footwear){const prefix='./footwear/'+sex+'_'+footwear;const [shoe,mask]=await Promise.all([verifiedFetch(prefix+'.glb').then(r=>r.arrayBuffer()).then(parseGlb),verifiedFetch(prefix+'-coverage.json').then(r=>r.json())]);bytes=composeFootwear(inputs,shoe,mask)}else bytes=configure(inputs);")
 worker.write_text(s)
 # Both creation paths pass the independent slot to that same worker.
 for name in ['editor-browser_lab.mjs','world-g2-runtime-phase.mjs']:
  p=stage/name;s=p.read_text()
  s=patch(s,'function configureBody(sex,axes,outfit){','function configureBody(sex,axes,outfit,footwear=null){')
  s=patch(s,'w.postMessage({id,sex,axes,outfit})','w.postMessage({id,sex,axes,outfit,footwear})')
  s=patch(s,"check(baseMeshes.length===3,'I2 configured body+outfit');const outfit=part(model,'Ready_outfit').meshInstances;", "const footwear=renders(model).filter(c=>c.entity.name==='Ready_footwear').flatMap(c=>c.meshInstances);check(baseMeshes.length===3+footwear.length,'I2 configured body+outfit+footwear');const outfit=[...part(model,'Ready_outfit').meshInstances,...footwear];")
  s=patch(s,"check(outfit.length===1&&outfit[0].material.blendType===pc.BLEND_NONE&&outfit[0].material.depthWrite,'actual opaque outfit');","check(outfit.length===1+footwear.length&&outfit.every(m=>m.material.blendType===pc.BLEND_NONE&&m.material.depthWrite),'actual opaque outfit');")
  if name.startswith('world'):
   s=patch(s,'const exact=profiles.find(p=>p.sex===base.sex',"const footwear=r?.slots.footwear?.model??null;const exact=!footwear&&profiles.find(p=>p.sex===base.sex")
   s=patch(s,'await configureBody(base.sex,base.axes,base.outfitId);','await configureBody(base.sex,base.axes,base.outfitId,footwear);')
  else:
   s=patch(s,'await configureBody(old.p.sex,axes,outfit)','await configureBody(old.p.sex,axes,outfit,(selection||old.r).slots.footwear?.model??null)')
  # New worker identity for returning Safari users.
  s=s.replace("../src/appearance-recipe.mjs?v=face1","../src/appearance-recipe.mjs?v=face1-footwear1")
  s=s.replace("?mob=2e&cas-world-session=","?mob=2e&footwear=1&cas-world-session=")
  s=s.replace("'./editor-body-worker.mjs'","'./editor-body-worker.mjs?v=shoes1'")
  if name.startswith('editor'):s=s.replace("'./editor-body-worker.mjs?v=shoes1'+location.search","'./editor-body-worker.mjs?v=shoes1&'+location.search.slice(1)")
  else:s=s.replace("'./editor-body-worker.mjs?v=shoes1'+", "'./editor-body-worker.mjs?v=shoes1&'+")
  p.write_text(s)
 # Bump shared generated imports together, including the recipe allowlist.
 for p in stage.glob('*.mjs'):
  s=p.read_text()
  for n in ['editor-browser_lab.mjs','editor-recipe.mjs','editor-verified-cache.mjs','world-g2-runtime-phase.mjs']:
   import re
   s=re.sub(r'([\'\"]\./'+re.escape(n)+r')(\?[^\'\"]*)?([\'\"])',lambda m:m[1]+(m[2]+'&' if m[2] else '?')+'footwear=1'+m[3],s)
  p.write_text(s)

 html=stage/'editor.html';s=html.read_text();s=patch(s,'editor-browser_lab.mjs?mob=2e-r13-skin1-face1','editor-browser_lab.mjs?mob=2e-r13-skin1-face1&footwear=1');html.write_text(s)
