"""Measure served food after the last native/CAS bone and seat writers."""
import copy
import json

OBSERVE = """async ({cook,diner})=>{
 const pc=await import('playcanvas'),app=pc.Application.getApplication();
 const native=id=>id==='alex'||id==='mira';
 function rig(id){
  const scene=app.root.findByName(native(id)?'Meshy '+(id==='alex'?'Alex':'Mira')+' visual':'CAS resident '+id);
  const model=native(id)?scene.children[0]:scene.children.find(n=>n.name.startsWith('Actor ')&&n.enabled);
  const joint=(side,index)=>model.findByName(native(id)?
   'mixamorig:'+(side==='R'?'Right':'Left')+'Hand'+(index==null?'':['Index','Middle','Ring','Pinky'][index]+'1'):
   (index==null?'wrist':'finger'+(index+2)+'-1')+'.'+side);
  function palm(side){
   const wrist=joint(side).getPosition().clone();
   const k=[0,1,2,3].map(i=>joint(side,i).getPosition().clone());
   const across=k[0].clone().sub(k[3]),width=across.length();across.normalize();
   const forward=k.reduce((p,x)=>p.add(x),new pc.Vec3()).mulScalar(.25).sub(wrist);
   forward.sub(across.clone().mulScalar(forward.dot(across)));
   const normal=new pc.Vec3().cross(forward,across).normalize().mulScalar(side==='L'?-1:1);
   return wrist.add(forward.mulScalar(.72)).add(normal.mulScalar(width*.16));
  }
  return {model,palm};
 }
 const actor=rig(cook||diner);
 const spoon=diner&&(native(diner)?app.root:actor.model).findByName('CAS kitchen meal');
 const plate=diner&&app.root.findByName('F4F plate '+diner);
 const tray=cook&&app.root.findByName((native(cook)?'F4G.2 tray ':'CAS carried plate ')+cook);
 if(diner?(!spoon?.enabled||!plate?.enabled):!tray?.enabled)throw Error('Missing paused meal props');
 function gap(point,node,rim){
  const world=node.getWorldTransform(),p=world.clone().invert().transformPoint(point);
  const clamp=x=>Math.min(.5,Math.max(-.5,x));
  const size=2*Math.hypot(p.x,p.z);
  const nearest=new pc.Vec3(rim?p.x/size:clamp(p.x),clamp(p.y),rim?p.z/size:clamp(p.z));
  return point.distance(world.transformPoint(nearest));
 }
 window.mealTrace=[];
 app.on('frameend',()=>{
  const s=__A5World.snapshot();
  const who=id=>s.people?.[id]?.actor??s.population?.residentsById?.[id]?.actor??(id==='alex'?s:s.otherSim);
  const action=who(cook||diner).action;
  if(diner){
   const [handle,bowl]=spoon.children;
   mealTrace.push({stage:action?.diningStage??null,paused:s.paused,visible:spoon.enabled&&plate.enabled,
    scoop:bowl.getPosition().distance(plate.getPosition()),grip:gap(actor.palm('R'),handle,false),
    position:handle.getPosition().toArray()});
  }else mealTrace.push({stage:action?.cookStage??null,paused:s.paused,visible:tray.enabled,
   rim:['L','R'].map(side=>gap(actor.palm(side),tray,true)),position:tray.getPosition().toArray()});
 });
}"""


def actor(root, who):
    if who == 'alex':
        return root
    if who == 'mira':
        return root['otherSim']
    return root['population']['residentsById'][who]['actor']


async def meal_contacts(fresh, rows, motions, out):
    for kind, who in [('cook','alex'), ('cook','resident_4'), ('meal','mira'), ('meal','resident_3')]:
        cooking = kind == 'cook'
        root = copy.deepcopy(motions['food'][kind])
        guest = actor(root, 'resident_3')
        current = actor(root, who)
        if current is not guest:
            current['position'], guest['position'] = guest['position'], current['position']
            current['action'], guest['action'] = guest['action'], None
        if cooking:
            current['action'].update(phase='walking', cookStage='toFridgeStore', elapsed=0)
            # Last two verified path segments of this kitchen, after the bend.
            current['position'] = dict(x=4.64, z=-.78)
        ctx, page = await fresh(root, small=who in ('resident_4','mira'), record=True)
        try:
            await rows(page, 2)
            await page.evaluate(OBSERVE, dict(cook=who if cooking else None, diner=None if cooking else who))
            await page.wait_for_function('()=>mealTrace.length>=4')
            held = await page.evaluate('mealTrace.slice(-3)')
            for r in held:
                assert r['visible'] and r['paused'], r
                if cooking:
                    assert max(r['rim']) < .03, r
                else:
                    assert r['scoop'] < .11 and r['grip'] < .02, r
                assert max(abs(x-y) for x,y in zip(r['position'],held[0]['position'])) < .002, held
            await page.evaluate('id=>'+('__A5World.focusResident(id)' if cooking else '__A5World.focusSeat(id)'),who)
            await page.screenshot(path=str(out / ('food-' + who + '.png')))
            if cooking:
                await page.locator('#speed-btn').tap()
            await page.locator('#pause-btn').tap()
            try:
                if cooking:
                    await page.wait_for_function("()=>mealTrace.some(r=>r.stage==='storing')&&!mealTrace.at(-1).stage",timeout=60000)
                else:
                    await page.wait_for_function('()=>mealTrace.filter(r=>!r.paused).length>=19',timeout=30000)
                    await page.locator('#pause-btn').tap()
                    await page.wait_for_function('()=>mealTrace.slice(-4).every(r=>r.paused)')
            finally:
                trace = await page.evaluate('mealTrace')
                (out / ('transfer-' + who + '.json')).write_text(json.dumps(trace))
            if cooking:
                moving = [r for r in trace if r['stage']=='toFridgeStore' and not r['paused']]
                assert len(moving) >= 3 and all(r['visible'] and max(r['rim']) < .03 for r in moving), moving[-3:]
                stored = [r for r in trace if r['stage']=='storing']
                assert stored and all(r['visible'] for r in stored) and not trace[-1]['visible']
                assert max(abs(a-b) for a,b in zip(stored[-1]['position'],[3.24,1.38,-2.22])) < .002, stored[-1]
                print('TRAY_CONTACT',who,len(moving),max(max(r['rim']) for r in moving),flush=True)
            else:
                assert all(r['visible'] and r['grip'] < .02 for r in trace), trace[-3:]
                print('MEAL_CONTACT',who,len(trace),max(r['grip'] for r in trace),flush=True)
        finally:
            await ctx.close()
