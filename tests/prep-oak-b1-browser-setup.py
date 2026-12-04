"""Prepare only the native browser test fixture; never patch production runtime or assets."""
from pathlib import Path as P
test=P('game/tests/a5-world-browser.py')
# R4 broad rig test: exact prior geometry and technique. Build actual native
# held prep states for each resident via the same seed's real queue and stages.
seed_script=P('game/tests/a5-world-seed.mjs')
seed_source=seed_script.read_text()
# Legacy queue dispatch and arrival are driven by game.js, not tickHousehold.
# For a held-stage diagnostic use the same domain admission/arrival helpers.
seed_source="import {chooseResidentAction} from '../src/household.js';\nimport {arrive} from '../src/simulation.js';\n"+seed_source
seed_anchor='  motions={standing,carry,reading,watering,swimming,food,care,finalStages,dancer,speaker};'
assert seed_source.count(seed_anchor)==1
extra="""  const prepTrials=[];
  for(const [who,yaw] of [[dancer,0],[speaker,90],['alex',180],['mira',270]]){
   // R7: native queued journey starts at the fridge; no placement at prep.
   const recipeId=who===dancer?'cook.herb-soup':who===speaker?'cook.pancakes':'cook.soup';
   const journey=homeKitchen();journey.kitchen.pantry.herbs=4;
   journey.world.furniture.instances.find(i=>i.instanceId==='shop-prep-901').yaw=yaw;
   const start=furnitureActionApproach(journey.world,'fridge');
   check(start&&residentCollisionFree(journey,who,start),'journey fridge approach '+who);
   getActor(journey,who).position={...start};
   getActor(journey,who).needs.hunger=95;
   check(enqueueAction(journey.actionQueues,who,{type:'object',actionId:'cook',targetInstanceId:'shop-stove-902',recipeId}),'journey native queue '+who);
   const queued=loadHousehold(copy(journey));
   check(queued.actionQueues.byResident[who].some(a=>a.actionId==='cook'),'journey restored queue '+who);
   const r=homeKitchen();r.kitchen.pantry.herbs=4;
   const table=r.world.furniture.instances.find(i=>i.instanceId==='shop-prep-901');
   table.yaw=yaw;
   // Seed canonical arrival points, not full-route evidence. CAS queue dispatch
   // is in tickHousehold; legacy dispatch and arrival are owned by game.js.
   // Use the same native admission/arrival helpers for the legacy held fixture.
   const actor=getActor(r,who);
   const place=goal=>{check(goal&&residentCollisionFree(r,who,goal),'prep trial approach '+who+' '+yaw);actor.position={...goal};};
   place(furnitureActionApproach(r.world,'fridge'));
   const legacy=who==='alex'||who==='mira';
   const detail=()=>JSON.stringify({action:actor.action,event:actor.event,position:actor.position});
   if(legacy){
    check(chooseResidentAction(r,'cook',false,who,'shop-stove-902',null,null,null,null,recipeId),'prep trial legacy admission '+who+' '+detail());
    check(actor.action?.phase==='walking'&&actor.action.cookStage==='toFridge','prep trial legacy fridge '+who+' '+detail());
    // Same arrival transition as game.js at the verified fridge approach.
    arrive(actor);actor.action.cookStage='taking';
    tickHousehold(r,5);
   }else{
    check(enqueueAction(r.actionQueues,who,{type:'object',actionId:'cook',targetInstanceId:'shop-stove-902',recipeId}),'prep trial queue '+who);
    tickHousehold(r,.1);tickHousehold(r,.1);tickHousehold(r,2.7);tickHousehold(r,5);
   }
   check(actor.action?.prepInstanceId===table.instanceId,'prep trial reserved '+who+' '+detail());
   if(legacy)check(actor.action.phase==='walking'&&actor.action.cookStage==='toPrep','legacy native toPrep '+who+' '+detail());
   place(furnitureActionApproach(r.world,'prep',table.instanceId));
   if(legacy){arrive(actor);actor.action.cookStage='preparing';}
   else tickHousehold(r,.1);
   tickHousehold(r,1.1);
   check(actor.action?.id==='cook'&&actor.action.phase==='using'&&actor.action.cookStage==='preparing','prep trial native stage '+who+' '+JSON.stringify(actor.action));
   const restored=loadHousehold(copy(r)),held=getActor(restored,who).action;
   check(held?.id==='cook'&&held.phase==='using'&&held.cookStage==='preparing'&&held.prepInstanceId===table.instanceId,'prep trial restore '+who+' '+JSON.stringify(held));
   prepTrials.push({id:who,yaw,recipeId,root:copy(restored),journey:copy(queued)});
  }
"""
seed_script.write_text(seed_source.replace(seed_anchor,extra+seed_anchor.replace('finalStages,dancer','finalStages,prepTrials,dancer')))
# Generate once with the already-qualified Node fixture code.
import subprocess
subprocess.run(['node','tests/a5-world-seed.mjs','../seed-r4.json'],cwd='game',check=True)
seed_script.write_text(seed_source)

# Replace the disposable browser test's kitchen branch with a strict multi-rig
# witness. Existing fresh(), rows(), error collection and timeout retained.
t=test.read_text()
start=t.index("   if scope in ('all','kitchen'):")
end=t.index("   if scope in ('all','care'):",start)
r4="""   if scope=='kitchen':
    # Real unpatched build, all four resident families, native FIFO and travel.
    cases=json.loads(P('seed-r4.json').read_text())['motions']['prepTrials']
    assert len(cases)==4,cases
    results=[]
    fixture='shop-prep-901'
    probe='''async ({who,fixture})=>{
      const pc=await import('playcanvas'),app=pc.Application.getApplication();
      const root=__A5World.snapshot(),legacy=who==='alex'||who==='mira';
      const a=legacy?__LifeSimGardenSessionQA().actors[who]:root.population.residentsById[who].actor;
      const item=app.root.findByName('F2 purchased / '+fixture),model=__LifeSimFurnitureVisualQA()[fixture];
      const board=window.__LifeSimPrepBoardQA?.(fixture)||null;
      const bowl=window.__LifeSimPrepBowlQA?.(fixture)||null;
      const ingredients=window.__LifeSimPrepIngredientsQA?.(fixture)||null;
      const props=['F4G chopped ingredients','F4G prep bowl','F4G cutting board','LifeSim prep bowl A1','LifeSim prep ingredients'].map(name=>!!item?.findByName(name)?.enabled);
      const knives=[];function scan(n){if(n.name==='CAS kitchen prep'&&n.enabled)knives.push(n.name);for(const child of n.children||[])scan(child);}scan(app.root);
      return {minutes:root.minutes,paused:root.paused,action:a.action,position:a.position,model,props,board,bowl,ingredients,knives:knives.length,trial:window.__PrepTrial||null,live:window.__PrepLiveContact?.()||null,sequence:window.__PrepTrialSequence||0,kitchen:root.kitchen};
    }'''
    for case in cases:
     who=case['id'];legacy=who in ('alex','mira');label=who+'-'+str(case['yaw'])
     ctx,page=await fresh(case['journey'])
     await rows(page,2)
     await page.wait_for_function("(id)=>{const s=window.__LifeSimFurnitureVisualQA?.()[id];return s?.phase==='ready'&&s.sku==='prep.oak'&&s.modelMeshes===1&&!s.fallbackEnabled}",arg=fixture,timeout=30000)
     await page.wait_for_function("(id)=>window.__LifeSimPrepBoardQA?.(id)?.ready===true",arg=fixture,timeout=30000)
     await page.wait_for_function("(id)=>window.__LifeSimPrepBowlQA?.(id)?.ready===true",arg=fixture,timeout=30000)
     await page.wait_for_function("(id)=>window.__LifeSimPrepIngredientsQA?.(id)?.ready===true",arg=fixture,timeout=30000)
     expected={'cook.soup':{'vegetables'},'cook.herb-soup':{'vegetables','herbs'},'cook.pancakes':{'flour','milk'}}[case['recipeId']]
     actual_vertices=await page.evaluate('''async id=>{const pc=await import('playcanvas'),node=pc.Application.getApplication().root.findByName('F2 purchased / '+id)?.findByName('Meshy furniture prep.oak');const meshes=node.findComponents('render').filter(c=>c.enabled&&c.entity.enabled).flatMap(c=>c.meshInstances);const p=[];if(meshes.length!==1)throw Error('wrong prep mesh');meshes[0].mesh.getPositions(p);return {vertices:p.length/3,top:Math.max(...p.filter((_,i)=>i%3===1))};}''',fixture)
     assert actual_vertices['vertices']==1289 and abs(actual_vertices['top']-.945)<1e-5,actual_vertices
     await page.evaluate("(id)=>__LifeSimFocusObjectQA(id,30)",fixture)
     args={'who':who,'fixture':fixture}
     read=lambda:page.evaluate(probe,args)
     first=await read()
     assert first['paused'] and first['model']['modelMeshes']==1 and not first['action'],first
     assert not any(first['props']) and not first['knives'],first
     stages=[];trace=[];last_seq=-1;contacts=[];transitions=[];prepared=False
     def observe(s,identity):
      assert s['model']['modelId']==identity and s['model']['modelMeshes']==1 and not s['model']['fallbackEnabled'],s
      a=s['action'] or {};stage=a.get('cookStage')
      if stage and (not stages or stages[-1]!=stage):stages.append(stage)
      trace.append({'stage':stage,'phase':a.get('phase'),'position':s['position'],'minutes':s['minutes'],'props':s['props'],'knives':s['knives']})
      return a
     identity=first['model']['modelId']
     await page.locator('#pause-btn').tap()
     deadline=time.monotonic()+80
     while time.monotonic()<deadline:
      s=await read();a=observe(s,identity)
      if a.get('cookStage')=='preparing' and a.get('phase')=='using':
       assert a.get('prepInstanceId')==fixture,a
       trial=s['trial']
       if trial and s['sequence']!=last_seq:
        last_seq=s['sequence']
        if trial.get('phase')=='working':
         assert s['knives']==1 and trial['knifeModel']=='A1' and trial['knifeVertices']==123,(who,trial,s['knives'])
         g=trial['grip'];assert g['palmGripDistance']<=.002 and g['wristSeparation']>.025 and g['palmAlignment']>.98 and min(g['fingerCurls'])>.45,(who,g)
         assert s['board']['ready'] and s['board']['visible'] and s['board']['vertices']==2313 and abs(s['board']['top']-.96235048)<1e-5,(who,s['board'])
         assert trial['boardTop'] is not None and abs(trial['boardTop']-s['board']['top'])<1e-5,(who,trial)
         b=s['bowl'];assert b['ready'] and b['visible'] and not b['fallbackVisible'] and b['vertices']>100,(who,b)
         assert abs(b['lo'][1]-.944700394)<.001 and abs(b['hi'][1]-1.045169361)<.001 and b['lo'][0]-.04>=.08,(who,b)
         # Conservative bowl AABB clearance for actual wrists, knife and all grip joints.
         def boxgap(p):return math.sqrt(sum(max(l-v,0,v-h)**2 for v,l,h in zip(p,b['lo'],b['hi'])))
         assert all(boxgap([p['x'],p['y'],p['z']])>=.025 for p in trial['wrists']), (who,trial,b)
         assert all(boxgap([p['x'],p['y'],p['z']])>=.005 for p in trial['bladeCorners']), (who,trial,b)
         ing=s['ingredients'];assert ing and ing['ready'] and not ing['failed'] and not ing['fallbackVisible'] and set(ing['plan'])==expected and {v['key'] for v in ing['props']}==expected,(who,ing,expected)
         for prop in ing['props']:
          assert prop['vertices']>0 and all(math.isfinite(x) for x in prop['lo']+prop['hi']),prop
          assert all(math.sqrt(sum(max(l-v,0,v-h)**2 for v,l,h in zip([point['x'],point['y'],point['z']],prop['lo'],prop['hi'])))>=.003 for point in trial['bladeCorners']),(who,prop,trial)
          assert all(math.sqrt(sum(max(l-v,0,v-h)**2 for v,l,h in zip([point['x'],point['y'],point['z']],prop['lo'],prop['hi'])))>=.015 for point in trial['wrists']),(who,prop,trial)
         contacts.append({**trial,'ingredients':ing})
        elif trial.get('phase') in ('turning','settling'):
         assert not contacts,('tool lost after work began',who,trial)
         assert s['knives']==0,(who,trial,s['knives'])
         transitions.append(trial)
       if len(contacts)>=2 and contacts[-1]['elapsed']-contacts[0]['elapsed']>=1.5 and not prepared:
        prepared=True
        await page.locator('#pause-btn').tap()
        # Assert live world-space transforms after multiple paused render frames.
        await page.wait_for_timeout(200)
        held=await read()
        assert held['paused'] and (held['action'] or {}).get('cookStage')=='preparing',held
        await page.wait_for_timeout(250)
        still=await read()
        assert still['minutes']==held['minutes'] and still['position']==held['position'],(held,still)
        assert any(still['props']) and still['knives']==1,still
        for snap in [held,still]:
         assert snap['bowl']['visible'] and not snap['bowl']['fallbackVisible'],snap
         assert {p['key'] for p in snap['ingredients']['props']}==expected and not snap['ingredients']['fallbackVisible'],snap
        for snap in [held,still]:
         live=snap['live']
         assert live and live['knifeModel']=='A1' and live['knifeVertices']==123 and live['targetId']==fixture and live['wristError']<=.025 and live['tipError']<=.025 and live['gripDistance']<=.002 and live['bladeMin']>=.94,(who,live)
         assert live['board']['visible'] and live['board']['vertices']==2313 and abs(live['board']['top']-.96235048)<1e-5 and live['bladeMin']>=live['board']['top']-.001,(who,live)
         g=live['grip'];assert g['wristSeparation']>.025 and g['palmAlignment']>.98 and min(g['fingerCurls'])>.45,(who,g)
        assert max(math.dist(a,b) for a,b in zip(held['live']['wrists'],still['live']['wrists']))<=.002,(held['live'],still['live'])
        assert math.dist(held['live']['tip'],still['live']['tip'])<=.002,(held['live'],still['live'])
        (out/('prep-pause-'+label+'.json')).write_text(json.dumps({'held':held['live'],'still':still['live']},indent=2))
        print('PREP_PAUSE_LIVE_PASS',who,json.dumps(still['live']),flush=True)
        await page.screenshot(path=str(out/('prep-integrated-held-'+label+'.png')))
        for angle in [30,110]:
         assert await page.evaluate('(yaw)=>__LifeSimFocusKnifeQA(yaw)',angle)
         await page.wait_for_timeout(180)
         await page.screenshot(path=str(out/('prep-grip-'+label+'-'+str(angle)+'.png')))
        await page.evaluate('(id)=>__LifeSimFocusObjectQA(id,30)',fixture)
        if not legacy:
         await page.reload(wait_until='domcontentloaded');await page.locator('#loading').wait_for(state='hidden',timeout=90000);await rows(page,2)
         await page.wait_for_function("(id)=>{const s=window.__LifeSimFurnitureVisualQA?.()[id];return s?.phase==='ready'&&s.sku==='prep.oak'&&s.modelMeshes===1&&!s.fallbackEnabled}",arg=fixture,timeout=30000)
         recovered=await read()
         assert recovered['paused'] and (recovered['action'] or {}).get('cookStage')=='preparing' and recovered['position']==held['position'],recovered
         await page.wait_for_function("(id)=>window.__LifeSimPrepBoardQA?.(id)?.visible===true",arg=fixture,timeout=30000)
         await page.wait_for_function("(id)=>window.__LifeSimPrepBowlQA?.(id)?.visible===true",arg=fixture,timeout=30000)
         await page.wait_for_function("(a)=>{const s=window.__LifeSimPrepIngredientsQA?.(a.id);return s?.ready&&!s.fallbackVisible&&s.props.map(p=>p.key).sort().join(',')===a.keys}",arg={'id':fixture,'keys':','.join(sorted(expected))},timeout=30000)
         identity=recovered['model']['modelId']
         await page.locator('#pick-'+who).tap();await page.locator('#plan-peek').tap()
         await page.locator('#queue-active').get_by_role('button',name='Прервать текущее действие',exact=False).tap()
         await page.locator('#queue-close').tap()
         await page.wait_for_function("(id)=>__A5World.snapshot().population.residentsById[id].actor.action===null",arg=who)
         await page.locator('#pause-btn').tap()
         await page.wait_for_timeout(350)
         done=await read();observe(done,identity)
         assert not done['action'] and not any(done['props']) and not done['knives'],done
         assert done['kitchen']['prepared']==first['kitchen']['prepared'] and done['kitchen']['pantry']==first['kitchen']['pantry'],(first['kitchen'],done['kitchen'])
         break
        await page.locator('#pause-btn').tap()
      if legacy and prepared and not a and 'storing' in stages:
       done=s
       break
      await page.wait_for_timeout(35)
     else:raise AssertionError(('journey deadline',who,stages,trace[-8:]))
     assert prepared and 'taking' in stages and 'toPrep' in stages and 'preparing' in stages,(who,stages)
     assert max(math.dist([x['position']['x'],x['position']['z']],[first['position']['x'],first['position']['z']]) for x in trace)>.2,trace
     assert len(contacts)>=2 and contacts[-1]['elapsed']-contacts[0]['elapsed']>=1.5,contacts
     assert max((x['lean']['footResidual'] for x in contacts if x['lean']),default=0)<=.001,contacts
     assert contacts[0]['elapsed']<=3.0,('excessive entry delay',who,contacts[0],transitions)
     assert max(max(x['errors']) for x in contacts)<=.025 and max(x['tipResidual'] for x in contacts)<=.025 and min(v['y'] for x in contacts for v in x['bladeCorners'])>=.94,contacts
     assert min(v['y']-x['boardTop'] for x in contacts for v in x['bladeCorners'])>=-.001,contacts
     if legacy:
      assert all(x in stages for x in ['toStove','cooking','toFridgeStore','storing']),stages
      assert not done['action'] and not any(done['props']) and not done['knives'],done
      recipe=await page.evaluate("async()=>{const {kitchenRecipe}=await import('/src/kitchen.js');return kitchenRecipe('cook.soup')}")
      for k,n in recipe['requires'].items():assert first['kitchen']['pantry'][k]-done['kitchen']['pantry'][k]==n,(first['kitchen'],done['kitchen'],recipe)
      total=lambda k:sum(x['portions'] for x in k['prepared'] if x['recipeId']=='cook.soup')
      assert total(done['kitchen'])-total(first['kitchen'])==recipe['portions'],(first['kitchen'],done['kitchen'],recipe)
     report={'actor':who,'yaw':case['yaw'],'recipeId':case['recipeId'],'ingredientKeys':sorted(expected),'stages':stages,'samples':len(trace),'contactSamples':len(contacts),'entryTransitions':len(transitions),'firstContact':contacts[0]['elapsed'],'maxWristResidual':max(max(x['errors']) for x in contacts),'completion':legacy,'reloadCancel':not legacy,'stockBefore':first['kitchen'],'stockAfter':done['kitchen']}
     results.append(report)
     (out/('prep-integrated-'+label+'.json')).write_text(json.dumps({'report':report,'trace':trace,'contacts':contacts,'transitions':transitions},indent=2))
     print('PREP_INTEGRATED_RESULT',json.dumps(report),flush=True)
     await ctx.close()
    assert len(results)==4,results
    (out/'prep-integrated-summary.json').write_text(json.dumps(results,indent=2))
    completed.append('kitchen')
"""
test.write_text(t[:start]+r4+t[end:])
print('PREP_R4_MULTIRIG_READY',flush=True)
