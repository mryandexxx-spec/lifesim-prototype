"""Prepare disposable prep fixtures; production runtime, baseline seed and browser stay unmodified.
One fixture generation, two separately bounded SKU commands. Held fixture roots are
historical diagnostics only: the production witness always starts case['journey'].
"""
from pathlib import Path as P
import hashlib, shutil, subprocess

BASE_BROWSER = '7ab0911b566a3e55bab5959417e162bf32c56c1b'
BASE_SEED = '054062a69f2240a07fc6cbd6f0be06e7b6a8345e'
def blob(data):
 return hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()

def prepare():
 test=P('game/tests/a5-world-browser.py');seed_script=P('game/tests/a5-world-seed.mjs')
 original_seed=seed_script.read_bytes();original_browser=test.read_bytes()
 assert blob(original_seed)==BASE_SEED,('unexpected baseline seed',blob(original_seed))
 assert blob(original_browser)==BASE_BROWSER,('unexpected baseline browser',blob(original_browser))
 seed_source="import {chooseResidentAction} from '../src/household.js';\nimport {arrive} from '../src/simulation.js';\n"+original_seed.decode()
 seed_anchor='  motions={standing,carry,reading,watering,swimming,food,care,finalStages,dancer,speaker};'
 assert seed_source.count(seed_anchor)==1
 extra="  const prepTrials=[];\n  for(const sku of ['prep.oak','prep.stone'])for(const [who,yaw] of [[dancer,0],[speaker,90],['alex',180],['mira',270]]){\n   // R7: native queued journey starts at the fridge; no placement at prep.\n   const recipeId=who===dancer?'cook.herb-soup':who===speaker?'cook.pancakes':'cook.soup';\n   const journey=homeKitchen();journey.kitchen.pantry.herbs=4;\n   Object.assign(journey.world.furniture.instances.find(i=>i.instanceId==='shop-prep-901'),{yaw,itemDefinitionId:sku});\n   const start=furnitureActionApproach(journey.world,'fridge');\n   check(start&&residentCollisionFree(journey,who,start),'journey fridge approach '+who);\n   getActor(journey,who).position={...start};\n   getActor(journey,who).needs.hunger=95;\n   check(enqueueAction(journey.actionQueues,who,{type:'object',actionId:'cook',targetInstanceId:'shop-stove-902',recipeId}),'journey native queue '+who);\n   const queued=loadHousehold(copy(journey));\n   check(queued.actionQueues.byResident[who].some(a=>a.actionId==='cook'),'journey restored queue '+who);\n   const r=homeKitchen();r.kitchen.pantry.herbs=4;\n   const table=r.world.furniture.instances.find(i=>i.instanceId==='shop-prep-901');\n   table.yaw=yaw;table.itemDefinitionId=sku;\n   // Seed canonical arrival points, not full-route evidence. CAS queue dispatch\n   // is in tickHousehold; legacy dispatch and arrival are owned by game.js.\n   // Use the same native admission/arrival helpers for the legacy held fixture.\n   const actor=getActor(r,who);\n   const place=goal=>{check(goal&&residentCollisionFree(r,who,goal),'prep trial approach '+who+' '+yaw);actor.position={...goal};};\n   place(furnitureActionApproach(r.world,'fridge'));\n   const legacy=who==='alex'||who==='mira';\n   const detail=()=>JSON.stringify({action:actor.action,event:actor.event,position:actor.position});\n   if(legacy){\n    check(chooseResidentAction(r,'cook',false,who,'shop-stove-902',null,null,null,null,recipeId),'prep trial legacy admission '+who+' '+detail());\n    check(actor.action?.phase==='walking'&&actor.action.cookStage==='toFridge','prep trial legacy fridge '+who+' '+detail());\n    // Same arrival transition as game.js at the verified fridge approach.\n    arrive(actor);actor.action.cookStage='taking';\n    tickHousehold(r,5);\n   }else{\n    check(enqueueAction(r.actionQueues,who,{type:'object',actionId:'cook',targetInstanceId:'shop-stove-902',recipeId}),'prep trial queue '+who);\n    tickHousehold(r,.1);tickHousehold(r,.1);tickHousehold(r,2.7);tickHousehold(r,5);\n   }\n   check(actor.action?.prepInstanceId===table.instanceId,'prep trial reserved '+who+' '+detail());\n   if(legacy)check(actor.action.phase==='walking'&&actor.action.cookStage==='toPrep','legacy native toPrep '+who+' '+detail());\n   place(furnitureActionApproach(r.world,'prep',table.instanceId));\n   if(legacy){arrive(actor);actor.action.cookStage='preparing';}\n   else tickHousehold(r,.1);\n   tickHousehold(r,1.1);\n   check(actor.action?.id==='cook'&&actor.action.phase==='using'&&actor.action.cookStage==='preparing','prep trial native stage '+who+' '+JSON.stringify(actor.action));\n   const restored=loadHousehold(copy(r)),held=getActor(restored,who).action;\n   check(held?.id==='cook'&&held.phase==='using'&&held.cookStage==='preparing'&&held.prepInstanceId===table.instanceId,'prep trial restore '+who+' '+JSON.stringify(held));\n   prepTrials.push({id:who,yaw,sku,recipeId,root:copy(restored),journey:copy(queued)});\n  }\n"
 generated=seed_source.replace(seed_anchor,extra+seed_anchor.replace('finalStages,dancer','finalStages,prepTrials,dancer'))
 try:
  seed_script.write_text(generated)
  subprocess.run(['node','tests/a5-world-seed.mjs','../seed-r4.json'],cwd='game',check=True)
 finally:
  seed_script.write_bytes(original_seed)
 assert blob(seed_script.read_bytes())==BASE_SEED
 qa=P('game/site/qa');qa.mkdir(parents=True,exist_ok=True)
 shutil.copyfile('game/tests/prep-worktop-observer.mjs',qa/'prep-worktop-observer.mjs')
 t=original_browser.decode();start=t.index("   if scope in ('all','kitchen'):");end=t.index("   if scope in ('all','care'):",start)
 branch="""   if scope=='kitchen':
    import runpy
    prep_driver=runpy.run_path('game/tests/prep-worktop-browser.py')
    await prep_driver['run'](fresh=fresh,rows=rows,out=out)
    completed.append('kitchen')
"""
 test.write_text(t[:start]+branch+t[end:])
 print('PREP_WORKTOP_READY cases=8 sku=PREP_WORKTOP_SKU baselineSeedRestored=true',flush=True)

if __name__=='__main__':prepare()
