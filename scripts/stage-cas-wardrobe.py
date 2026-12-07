"""Stage independent item descriptors and a common shared-worker compositor.
The three published mixed assets remain byte-identical for stale clients only.
"""
import json,re,pathlib,importlib.util,subprocess
P=pathlib.Path
def patch(s,a,b):
 if s.count(a)!=1:raise ValueError('wardrobe anchor '+a)
 return s.replace(a,b,1)
def relocate_editor_recipe(stage):
 # editor_runtime already copies current src/appearance-recipe.mjs.
 # Never reapply semantic changes to that copy. Only relocate its catalog import.
 recipe=stage/'editor-recipe.mjs'
 canonical=(P(__file__).resolve().parents[1]/'src/appearance-recipe.mjs').read_text()
 current=recipe.read_text()
 if current!=canonical:raise ValueError('wardrobe editor recipe must match canonical source before relocation')
 relocated=patch(current,"'./cas-wardrobe-catalog.mjs'","'../src/cas-wardrobe-catalog.mjs?v=wardrobe-template4'")
 recipe.write_text(relocated)

def install(stage):
 # Check source ownership before the more expensive asset assembly.
 relocate_editor_recipe(stage)
 spec=importlib.util.spec_from_file_location('cas_elegant',P(__file__).with_name('stage-cas-elegant.py'));e=importlib.util.module_from_spec(spec);spec.loader.exec_module(e);e.install(stage)
 spec=importlib.util.spec_from_file_location('wardrobe_derive',P(__file__).with_name('cas-wardrobe-derive.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);assets=m.build(stage)
 # Foot support references use the complete body accessor, independent of render masks.
 phase=stage/'world-g2-seat-phase.mjs';raw=phase.read_bytes()
 if m.sha(raw)!='039005974de19b74579553b7582a9eace99b62542eaeb82a01b9ce861b26d24e':raise ValueError('wardrobe seat reference source digest')
 s=raw.decode('utf-8')
 s=patch(s,',active=new Set(dense(g,p.indices))','')
 s=patch(s,'for(const i of active){const links=','for(let i=0;i<pos.length/3;i++){const links=')
 s=patch(s,"'visible foot geometry'","'canonical foot geometry'")
 phase.write_text(s)
 # The earlier mobile prebuild precedes elegant installation. Derive this
 # reference now from the verified original outfit and existing composer.
 subprocess.run(['node',str(P(__file__).with_name('cas-wardrobe-seat.mjs')),str(stage),json.dumps(assets,separators=(',',':'))],check=True)
 seat=json.loads((stage/'wardrobe-seat-build.json').read_text())
 extra=seat['assets']
 if set(extra)!={'i2/male_elegantsuit01-opaque.glb','i2/male_elegantsuit01-coverage.json','i2/mobile/male_elegantsuit01-seat.json'}:raise ValueError('wardrobe seat asset inventory')
 if seat['seatParity']!=8 or len(seat['negativeControls'])!=3:raise ValueError('wardrobe seat parity receipt')
 flat=seat['flatFootQualification']
 if flat['schema']!=1 or flat['success'] is not True:raise ValueError('wardrobe flat-foot qualification')
 if [flat[k] for k in ['legacyReferenceParity','footwearParity','maskedLegacyRejected']]!=[8,8,8] or len(flat['legacyCases'])!=8 or len(flat['footwearCases'])!=8 or len(flat['negativeControls'])!=3:raise ValueError('wardrobe flat-foot parity receipt')
 raw=phase.read_bytes()
 if flat['productionPhase']!={'path':'world-g2-seat-phase.mjs','bytes':len(raw),'sha256':m.sha(raw)} or flat['legacyPhase']['sha256']!='039005974de19b74579553b7582a9eace99b62542eaeb82a01b9ce861b26d24e':raise ValueError('wardrobe flat-foot source receipt')
 for name,receipt in extra.items():
  raw=(stage/name).read_bytes()
  if receipt!={'bytes':len(raw),'sha256':m.sha(raw)}:raise ValueError('wardrobe seat asset digest '+name)
 assets.update(extra)
 # Keep the fixed historical assets above; new pairs use only original sources.
 (stage/'wardrobe-compose.mjs').write_bytes(P(__file__).with_name('cas-wardrobe-compose.mjs').read_bytes())
 spec=importlib.util.spec_from_file_location('wardrobe_items',P(__file__).with_name('cas-wardrobe-items.py'));items=importlib.util.module_from_spec(spec);spec.loader.exec_module(items)
 spec=importlib.util.spec_from_file_location('wardrobe_batch',P(__file__).with_name('stage-cas-wardrobe-batch-assets.py'));batch=importlib.util.module_from_spec(spec);spec.loader.exec_module(batch)
 assets.update(batch.install(stage,P(__file__).resolve().parents[1]/'assets/cas-wardrobe-template-v4/lock.json',coverage_policy='template-inherited-slots-v1'))
 assets.update(items.build(stage))
 manifest=json.loads((stage/'wardrobe-items.json').read_text())
 subprocess.run(['node',str(P(__file__).with_name('cas-wardrobe-qualification.mjs')),str(stage)],check=True)
 subprocess.run(['node',str(P(__file__).with_name('cas-wardrobe-lower-qualification.mjs')),str(stage),str(stage)],check=True)
 cache=stage/'editor-verified-cache.mjs';s=cache.read_text();s=patch(s,'export async function fetchOriginal(','Object.assign(assets,'+json.dumps(assets,separators=(',',':'))+');\nexport async function fetchOriginal(');cache.write_text(s)
 worker=stage/'editor-body-worker.mjs';s=worker.read_text()
 module_hash=m.sha((stage/'wardrobe-compose.mjs').read_bytes())
 s="import {resolveWardrobe,prepareWardrobe,wardrobeCacheIdentity} from './wardrobe-compose.mjs?v="+module_hash+"';\n"+s
 original_outfits={'male':['male_casualsuit02','male_worksuit01'],'female':['female_sportsuit01','female_casualsuit02']}
 admitted={sex:list(dict.fromkeys(original_outfits[sex]+[entry.get('baseSource',name) for name,entry in manifest['sources'].items() if entry['sex']==sex and 'lower' in entry['items']])) for sex in original_outfits}
 s=patch(s,"{male:['male_casualsuit02','male_worksuit01'],female:['female_sportsuit01','female_casualsuit02']}",json.dumps(admitted,separators=(',',':')))
 s=patch(s,'data:{id,sex,axes,outfit,footwear=null}','data:{id,sex,axes,outfit,footwear=null,wardrobe=null}')
 s=patch(s,'self.onmessage=async',"""let wardrobeManifestPromise=null;
function wardrobeManifest(){
 if(!wardrobeManifestPromise)wardrobeManifestPromise=verifiedFetch('./wardrobe-items.json').then(r=>r.json()).catch(e=>{wardrobeManifestPromise=null;throw e});
 return wardrobeManifestPromise;
}
self.onmessage=async""")
 s=patch(s,'  const w=weights(axes);',"""  const manifest=wardrobe===null?null:await wardrobeManifest();
  const plan=wardrobe===null?null:resolveWardrobe(manifest,sex,outfit,wardrobe);
  const w=weights(axes);""")
 s=patch(s,"  const key='composed-shoes1-'+sex+'-'+outfit+'-'+(footwear??'barefoot')+'-'+(isRef?'reference':'latest'),label='generated/'+outfit+'.glb',axisKey=JSON.stringify(axes);\n  const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');","""  const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');
  const inputIdentity=plan?wardrobeCacheIdentity(manifest,plan,footwear):null;
  const key=plan?'composed-wardrobe1-'+sex+'-'+plan.selection.upper+'-'+plan.selection.lower+'-'+await digest(new TextEncoder().encode(inputIdentity))+'-'+(isRef?'reference':'latest'):'composed-shoes1-'+sex+'-'+outfit+'-'+(footwear??'barefoot')+'-'+(isRef?'reference':'latest');
  const label='generated/'+outfit+'.glb',axisKey=JSON.stringify(axes);""")
 s=patch(s,'if(hit?.axes===axisKey&&hit.bytes instanceof ArrayBuffer','if(hit?.axes===axisKey&&(!plan||hit.wardrobeInputIdentity===inputIdentity)&&hit.bytes instanceof ArrayBuffer')
 s=patch(s,"prebuiltPath=footwear?null:","prebuiltPath=footwear||wardrobe?null:")
 s=patch(s,"   const [body,lattice,garment,coverage,rig]=await Promise.all([input(sex+'-d1.glb'),mobileLattice(sex,axes),input(outfit+'-opaque.glb'),input(outfit+'-coverage.json',true),input('rig.json',true)]);\n   editorReport(label,'generating');\n   const inputs={body,lattice,garment,coverage,rig,sex,axes};","""   let inputs;
   if(plan){
    const [body,lattice,upper,lower,rig]=await Promise.all([input(sex+'-d1.glb'),mobileLattice(sex,axes),input(plan.upper.garment.path.slice(3)),input(plan.lower.garment.path.slice(3)),input('rig.json',true)]);
    const {garment,coverage}=prepareWardrobe({body,upper,lower,manifest,selection:plan.selection,sex,outfit});
    inputs={body,lattice,garment,coverage,rig,sex,axes};
   }else{
    const [body,lattice,garment,coverage,rig]=await Promise.all([input(sex+'-d1.glb'),mobileLattice(sex,axes),input(outfit+'-opaque.glb'),input(outfit+'-coverage.json',true),input('rig.json',true)]);
    inputs={body,lattice,garment,coverage,rig,sex,axes};
   }
   editorReport(label,'generating');""")
 s=patch(s,'cacheWrite(key,{axes:axisKey,bytes:data,sha256:await digest(data)})','cacheWrite(key,{axes:axisKey,bytes:data,sha256:await digest(data),...(plan?{wardrobeInputIdentity:inputIdentity}:{})})')
 worker.write_text(s)
 for name in ['editor-browser_lab.mjs','world-g2-runtime-phase.mjs']:
  p=stage/name;s=p.read_text()
  # Import same canonical helper from the existing recipe module URL.
  matches=re.findall(r"from ['\"]((?:\./editor-recipe|\.\./src/appearance-recipe)\.mjs[^'\"]*)['\"]",s)
  if len(set(matches))!=1:raise ValueError('wardrobe recipe import '+name+' '+str(matches))
  s="import {wardrobeSelection} from "+json.dumps(matches[0])+";\n"+s
  s=patch(s,'function configureBody(sex,axes,outfit,footwear=null){','function configureBody(sex,axes,outfit,footwear=null,wardrobe=null){')
  s=patch(s,'w.postMessage({id,sex,axes,outfit,footwear})','w.postMessage({id,sex,axes,outfit,footwear,wardrobe})')
  s=patch(s,"check(baseMeshes.length===3+footwear.length,'I2 configured body+outfit+footwear');const outfit=[...part(model,'Ready_outfit').meshInstances,...footwear];","const clothes=part(model,'Ready_outfit').meshInstances;check([1,2].includes(clothes.length)&&baseMeshes.length===2+clothes.length+footwear.length,'I2 configured body+outfit+footwear');const outfit=[...clothes,...footwear];")
  s=patch(s,"outfit.length===1+footwear.length&&outfit.every","outfit.length===clothes.length+footwear.length&&outfit.every")
  if name.startswith('world'):
   s="import {qualifiedRuntimeAppearance} from '../src/cas-runtime-catalog.mjs';\n"+s
   s=patch(s,"check(['male_casualsuit02','male_worksuit01','female_casualsuit02','female_sportsuit01'].includes(base.outfitId),'unqualified outfit');","check(qualifiedRuntimeAppearance(r??raw),'unqualified outfit');")
   s=patch(s,'editor-body-worker.mjs?mob=2e&footwear=1&cas-world-session=','editor-body-worker.mjs?mob=2e&footwear=1&separates=11&cas-world-session=')
   s=patch(s,"const exact=!footwear&&profiles.find","const wardrobe=r?wardrobeSelection(r):null;const exact=!footwear&&!wardrobe&&profiles.find")
   s=patch(s,'await configureBody(base.sex,base.axes,base.outfitId,footwear);','await configureBody(base.sex,base.axes,base.outfitId,footwear,wardrobe);')
  else:s=patch(s,'await configureBody(old.p.sex,axes,outfit,(selection||old.r).slots.footwear?.model??null)','await configureBody(old.p.sex,axes,outfit,(selection||old.r).slots.footwear?.model??null,wardrobeSelection(selection||old.r))')
  s=s.replace('editor-body-worker.mjs?v=shoes1','editor-body-worker.mjs?v=shoes1-separates11').replace('appearance-recipe.mjs?v=face1-footwear1','appearance-recipe.mjs?v=face1-footwear1-separates11')
  p.write_text(s)
 for p in stage.glob('*.mjs'):
  s=p.read_text()
  for n in ['editor-browser_lab.mjs','editor-recipe.mjs','editor-verified-cache.mjs','world-g2-runtime-phase.mjs','world-g2-seat-phase.mjs']:
   s=re.sub(r'([\'\"]\./'+re.escape(n)+r')(\?[^\'\"]*)?([\'\"])',lambda m:m[1]+(m[2]+'&' if m[2] else '?')+'separates=11'+m[3],s)
  p.write_text(s)
 p=stage/'editor.html';p.write_text(patch(p.read_text(),'editor-browser_lab.mjs?mob=2e-r13-skin1-face1&footwear=1','editor-browser_lab.mjs?mob=2e-r13-skin1-face1&footwear=1&separates=11'))

