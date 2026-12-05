"""Wire exact generated mixed outfits into the shared existing worker."""
import json,re,pathlib,importlib.util
P=pathlib.Path
def patch(s,a,b):
 if s.count(a)!=1:raise ValueError('wardrobe anchor '+a)
 return s.replace(a,b,1)
def install(stage):
 spec=importlib.util.spec_from_file_location('cas_elegant',P(__file__).with_name('stage-cas-elegant.py'));e=importlib.util.module_from_spec(spec);spec.loader.exec_module(e);e.install(stage)
 spec=importlib.util.spec_from_file_location('wardrobe_derive',P(__file__).with_name('cas-wardrobe-derive.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);assets=m.build(stage)
 cache=stage/'editor-verified-cache.mjs';s=cache.read_text();s=patch(s,'export async function fetchOriginal(','Object.assign(assets,'+json.dumps(assets,separators=(',',':'))+');\nexport async function fetchOriginal(');cache.write_text(s)
 worker=stage/'editor-body-worker.mjs';s=worker.read_text()
 s=patch(s,'data:{id,sex,axes,outfit,footwear=null}','data:{id,sex,axes,outfit,footwear=null,wardrobe=null}')
 s=patch(s,'  const w=weights(axes);',"  if(wardrobe!==null&&!({female:['female_mix_sport_casual'],male:['male_mix_elegant_casual']}[sex]??[]).includes(wardrobe))throw Error('unsupported separates');\n  const renderOutfit=wardrobe??outfit;\n  const w=weights(axes);")
 s=patch(s,"const key='composed-shoes1-'+sex+'-'+outfit","const key='composed-shoes1-'+sex+'-'+renderOutfit+(wardrobe?'-qualified-r4':'')")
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
   s=patch(s,"const exact=!footwear&&profiles.find","const wardrobe=r?wardrobeKey(r):null;const exact=!footwear&&!wardrobe&&profiles.find")
   s=patch(s,'await configureBody(base.sex,base.axes,base.outfitId,footwear);','await configureBody(base.sex,base.axes,base.outfitId,footwear,wardrobe);')
  else:s=patch(s,'await configureBody(old.p.sex,axes,outfit,(selection||old.r).slots.footwear?.model??null)','await configureBody(old.p.sex,axes,outfit,(selection||old.r).slots.footwear?.model??null,wardrobeKey(selection||old.r))')
  s=s.replace('editor-body-worker.mjs?v=shoes1','editor-body-worker.mjs?v=shoes1-separates4').replace('appearance-recipe.mjs?v=face1-footwear1','appearance-recipe.mjs?v=face1-footwear1-separates4')
  p.write_text(s)
 for p in stage.glob('*.mjs'):
  s=p.read_text()
  for n in ['editor-browser_lab.mjs','editor-recipe.mjs','editor-verified-cache.mjs','world-g2-runtime-phase.mjs']:
   s=re.sub(r'([\'\"]\./'+re.escape(n)+r')(\?[^\'\"]*)?([\'\"])',lambda m:m[1]+(m[2]+'&' if m[2] else '?')+'separates=4'+m[3],s)
  p.write_text(s)
 p=stage/'editor.html';p.write_text(patch(p.read_text(),'editor-browser_lab.mjs?mob=2e-r13-skin1-face1&footwear=1','editor-browser_lab.mjs?mob=2e-r13-skin1-face1&footwear=1&separates=4'))
