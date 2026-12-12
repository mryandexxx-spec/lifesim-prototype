"""Measure the two original skins in the mixed four-resident WebKit lane."""
import copy
import json
import math


async def check_dry_walk(fresh, rows, snapshot, out):
    for speed in (1, 3):
        root = copy.deepcopy(snapshot)
        queue = root['actionQueues']
        for who, actor, x, z, end_x, end_z in (
            ('alex', root, -.75, 3.3, 3.25, 3.3),
            ('mira', root['otherSim'], -1, .5, -1, -3.55),
        ):
            actor['position'] = dict(x=x, z=z)
            queue['byResident'][who] = [dict(type='move', seq=queue['nextSeq'], x=end_x, z=end_z)]
            queue['nextSeq'] += 1
        ctx, page = await fresh(root, small=speed == 3, record=True)
        try:
            await rows(page, 2)
            await page.evaluate("""async () => {
                const {Application}=await import('playcanvas'), app=Application.getApplication();
                const read=['Alex','Mira'].map(name=>{
                    const root=app.root.findByName('Meshy '+name+' visual');
                    const model=root.children[0], layer=model.anim.baseLayer;
                    const toes=['Left','Right'].map(side=>model.findByName('mixamorig:'+side+'ToeBase'));
                    if(!model.findComponents('render').some(r=>r.meshInstances.some(m=>m.skinInstance)))
                        throw Error('Missing skin '+name);
                    return ()=>{
                        const p=root.getPosition(), f=root.forward;
                        return {x:p.x,z:p.z,yaw:Math.atan2(-f.x,-f.z)*180/Math.PI,
                            visible:root.enabled,clip:layer.activeState,blend:layer.transitioning,
                            cycle:layer.activeStateCurrentTime/layer.activeStateDuration,
                            feet:toes.map(b=>{const t=b.getPosition();return [t.x,t.z]})};
                    };
                });
                window.dryFrames=[];
                app.on('frameend',()=>dryFrames.push(read.map(sample=>sample())));
            }""")
            if speed == 3:
                await page.locator('#speed-btn').tap()
            await page.wait_for_function('s=>__A5World.snapshot().speed===s', arg=speed)
            pause = page.locator('#pause-btn')
            await pause.tap()
            if speed == 1:
                await page.wait_for_function('()=>dryFrames.at(-1)?.[0].x>0')
                await pause.tap()
                await page.wait_for_function('()=>__A5World.snapshot().paused')
                start = await page.evaluate('dryFrames.length')
                await page.wait_for_function('n=>dryFrames.length>=n+4', arg=start)
                held = await page.evaluate('n=>dryFrames.slice(n,n+4)', start)
                assert all(frame == held[0] for frame in held), 'paused root or clip moved'
                assert all(s['clip'].startswith('Walking') for s in held[0])
                await pause.tap()
            await page.wait_for_function("""()=>{
                const r=dryFrames.at(-1);
                return r && Math.abs(r[0].x-3.25)<.001 && Math.abs(r[1].z+3.55)<.001 &&
                    r.every(s=>!s.clip.startsWith('Walking'));
            }""", timeout=60000)
            frames = await page.evaluate('dryFrames')
            (out / f'dry-walk-{speed}.json').write_text(json.dumps(frames))
            for idx, clip, yaw, stride, contacts in (
                (0, 'Walking', 90, 1.781, ((.27, .71), (.76, 1.24))),
                (1, 'Walking_Woman', 180, 1.794, ((.31, .78), (.82, 1.26))),
            ):
                check_stance([frame[idx] for frame in frames], clip, yaw, stride, contacts, speed)
        finally:
            await ctx.close()


def check_stance(samples, clip, yaw, stride, contacts, speed):
    # Source-calibrated low ToeBase intervals, excluding the idle crossfade.
    groups, previous, turns = {}, None, 0
    for s in samples:
        if s['clip'] != clip:
            continue
        assert s['visible'] and abs((s['yaw']-yaw+180) % 360-180) <= 10, s
        if previous:
            distance = math.hypot(s['x']-previous['x'], s['z']-previous['z'])
            delta = s['cycle'] - previous['cycle']
            if delta < -.5:
                turns += 1
                delta += 1
            assert abs(delta*stride-distance) < .001, (previous, s)
        previous = s
        if s['blend']:
            continue
        cycle = turns + s['cycle']
        for foot, (low, high) in enumerate(contacts):
            step = math.floor(cycle-low)
            if cycle-step <= high:
                groups.setdefault((foot, step), []).append(s['feet'][foot])
    drift = sorted(max(math.dist(a, b) for a in points for b in points)
                   for points in groups.values() if len(points) > 1)
    assert len(drift) >= 2, (clip, speed, drift)
    print('DRY_WALK', clip, speed, 'stances', len(drift),
          'p95', drift[math.ceil(.95*len(drift))-1], 'max', drift[-1], flush=True)
    assert drift[-1] <= .04, (clip, speed, drift)
