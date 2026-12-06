"""Wire exact generated mixed outfits into the shared existing worker."""
import json,re,pathlib,importlib.util,subprocess
P=pathlib.Path
def patch(s,a,b):
 if s.count(a)!=1:raise ValueError('wardrobe anchor '+a)
 return s.replace(a,b,1)
def install(stage):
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
 cache=stage/'editor-verified-cache.mjs';s=cache.read_text();s=patch(s,'export async function fetchOriginal(','Object.assign(assets,'+json.dumps(assets,separators=(',',':'))+');\nexport async function fetchOriginal(');cache.write_text(s)
 worker=stage/'editor-body-worker.mjs';s=worker.read_text()
 s=patch(s,"male:['male_casualsuit02','male_worksuit01']","male:['male_casualsuit02','male_worksuit01','male_elegantsuit01']")
 s=patch(s,'data:{id,sex,axes,outfit,footwear=null}','data:{id,sex,axes,outfit,footwear=null,wardrobe=null}')
 s=patch(s,'  const w=weights(axes);',"  const separates={female:{female_mix_sport_casual:'female_casualsuit02'},male:{male_mix_elegant_casual:'male_casualsuit02',male_mix_casual_elegant:'male_elegantsuit01'}};\n  if(wardrobe!==null&&separates[sex]?.[wardrobe]!==outfit)throw Error('unsupported separates');\n  const renderOutfit=wardrobe??outfit;\n  const w=weights(axes);")
 s=patch(s,"const key='composed-shoes1-'+sex+'-'+outfit","const key='composed-shoes1-'+sex+'-'+renderOutfit+(wardrobe?'-qualified-r5':'')")
 s=patch(s,"prebuiltPath=footwear?null:","prebuiltPath=footwear||wardrobe?null:")
 s=patch(s,"input(outfit+'-opaque.glb'),input(outfit+'-coverage.json',true)","input(renderOutfit+'-opaque.glb'),input(renderOutfit+'-coverage.json',true)")
 worker.write_text(s)
 for name in ['editor-browser_lab.mjs','world-g2-runtime-phase.mjs']:
  p=stage/name;s=p.read_text()
  # Import same canonical helper from the existing recipe module URL.
  matches=re.findall(r"from ['\"]((?:\./editor-recipe|\.\./src/appearance-recipe)\.mjs[^'\"]*)['\"]",s)
  if len(set(matches))!=1:raise ValueError('wardrobe recipe import '+name+' '+str(matches))
  s="import {wardrobeKey} from "+json.dumps(matches[0])+";\n"+s
  s=patch(s,'function configureBody(sex,axes,outfit,footwear=null){','function configureBody(sex,axes,outfit,footwear=null,wardrobe=null){')
  s=patch(s,'w.postMessage({id,sex,axes,outfit,footwear})','w.postMessage({id,sex,axes,outfit,footwear,wardrobe})')
  s=patch(s,"check(baseMeshes.length===3+footwear.length,'I2 configured body+outfit+footwear');const outfit=[...part(model,'Ready_outfit').meshInstances,...footwear];","const clothes=part(model,'Ready_outfit').meshInstances;check([1,2].includes(clothes.length)&&baseMeshes.length===2+clothes.length+footwear.length,'I2 configured body+outfit+footwear');const outfit=[...clothes,...footwear];")
  s=patch(s,"outfit.length===1+footwear.length&&outfit.every","outfit.length===clothes.length+footwear.length&&outfit.every")
  if name.startswith('world'):
   s="import {qualifiedRuntimeAppearance} from '../src/cas-runtime-catalog.mjs';\n"+s
   s=patch(s,"check(['male_casualsuit02','male_worksuit01','female_casualsuit02','female_sportsuit01'].includes(base.outfitId),'unqualified outfit');","check(qualifiedRuntimeAppearance(r??raw),'unqualified outfit');")
   s=patch(s,'editor-body-worker.mjs?mob=2e&footwear=1&cas-world-session=','editor-body-worker.mjs?mob=2e&footwear=1&separates=5&cas-world-session=')
   s=patch(s,"const exact=!footwear&&profiles.find","const wardrobe=r?wardrobeKey(r):null;const exact=!footwear&&!wardrobe&&profiles.find")
   s=patch(s,'await configureBody(base.sex,base.axes,base.outfitId,footwear);','await configureBody(base.sex,base.axes,base.outfitId,footwear,wardrobe);')
  else:s=patch(s,'await configureBody(old.p.sex,axes,outfit,(selection||old.r).slots.footwear?.model??null)','await configureBody(old.p.sex,axes,outfit,(selection||old.r).slots.footwear?.model??null,wardrobeKey(selection||old.r))')
  s=s.replace('editor-body-worker.mjs?v=shoes1','editor-body-worker.mjs?v=shoes1-separates5').replace('appearance-recipe.mjs?v=face1-footwear1','appearance-recipe.mjs?v=face1-footwear1-separates5')
  p.write_text(s)
 for p in stage.glob('*.mjs'):
  s=p.read_text()
  for n in ['editor-browser_lab.mjs','editor-recipe.mjs','editor-verified-cache.mjs','world-g2-runtime-phase.mjs','world-g2-seat-phase.mjs']:
   s=re.sub(r'([\'\"]\./'+re.escape(n)+r')(\?[^\'\"]*)?([\'\"])',lambda m:m[1]+(m[2]+'&' if m[2] else '?')+'separates=5'+m[3],s)
  p.write_text(s)
 p=stage/'editor.html';p.write_text(patch(p.read_text(),'editor-browser_lab.mjs?mob=2e-r13-skin1-face1&footwear=1','editor-browser_lab.mjs?mob=2e-r13-skin1-face1&footwear=1&separates=5'))
