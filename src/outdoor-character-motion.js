// Visual frames come from the saved action clock. The route owns translation.
import {gardenFeature,GARDEN_DURATION} from './gardening.js';

export function wateringFrame(world,actor){
  const a=actor?.action;
  if(a?.phase!=='using'||a.id!=='garden'||a.gardenActionId!=='water')return null;
  const bed=gardenFeature(world,a.targetInstanceId);
  if(!bed||!Number.isFinite(a.elapsed))return null;
  const ramp=Math.max(0,Math.min(1,a.elapsed/2,(GARDEN_DURATION.water-a.elapsed)/2));
  return {kind:'water',weight:ramp*ramp*(3-2*ramp),phase:a.elapsed*1.8,
    yaw:Math.atan2(bed.x-actor.position.x,bed.z-actor.position.z)*180/Math.PI};
}

/** Existing native garden stages share one render-only pose clock. */
export function gardenMotionFrame(world,actor){
 const water=wateringFrame(world,actor);if(water)return water;
 const a=actor?.action;
 if(a?.phase!=='using'||a.id!=='garden'||!Object.hasOwn(GARDEN_DURATION,a.gardenActionId)||!Number.isFinite(a.elapsed)||a.elapsed<0)return null;
 const bed=gardenFeature(world,a.targetInstanceId);if(!bed||!actor.position)return null;
 const progress=Math.max(0,Math.min(1,a.elapsed/1.2,(GARDEN_DURATION[a.gardenActionId]-a.elapsed)/1.2));
 return {kind:'garden',actionId:a.gardenActionId,weight:progress*progress*(3-2*progress),phase:a.elapsed*1.8,
  yaw:Math.atan2(bed.x-actor.position.x,bed.z-actor.position.z)*180/Math.PI};
}

export function createOutdoorMotion({pc,model,avatar}){
  const joints=['Left','Right'].map(side=>['Arm','ForeArm','Hand','UpLeg','Leg','Foot']
    .map(part=>model.findByName('mixamorig:'+side+part)));
  if(!pc.Script||!pc.Vec3||!pc.Quat||joints.flat().some(b=>!b?.getRotation||!b.getPosition))
    return null;
  const can=new pc.Entity('Watering can');
  avatar.addChild(can);
  function piece(name,type,color,position,scale,pitch=0){
    const e=new pc.Entity(name),mat=new pc.StandardMaterial();
    mat.diffuse=new pc.Color(...color);mat.update();
    e.addComponent('render',{type,material:mat});can.addChild(e);
    e.setLocalPosition(...position);e.setLocalScale(...scale);e.setLocalEulerAngles(pitch,0,0);
    return e;
  }
  const enamel=[.18,.48,.43];
  piece('Reservoir','cylinder',enamel,[0,-.13,.02],[.23,.24,.27]);
  piece('Handle','box',enamel,[0,.01,-.05],[.16,.035,.045]);
  for(const x of [-.069,.069])piece('Grip support','box',enamel,[x,-.025,-.05],[.026,.08,.042]);
  piece('Spout','cylinder',enamel,[0,-.09,.23],[.046,.29,.046],55);
  const nozzle=piece('Rose','sphere',enamel,[0,-.008,.35],[.081,.048,.079],55);
  const stream=piece('Water stream','cylinder',[.48,.83,.90],[0,0,0],[.025,.50,.025]);
  can.enabled=false;
  const from=new pc.Vec3(),to=new pc.Vec3(),local=new pc.Vec3();
  const swing=new pc.Quat(),q=new pc.Quat(),tilt=new pc.Quat();
  let frame=null;
  function aim(bone,tip,x,y,z){
    from.sub2(tip.getPosition(),bone.getPosition()).normalize();
    avatar.getRotation().transformVector(local.set(x,y,z).normalize(),to);
    swing.setFromDirections(from,to);
    q.mul2(swing,bone.getRotation());bone.setRotation(q);
  }
  return {
    setFrame(value){frame=value;can.enabled=value?.kind==='water';},
    apply(){
      if(!frame)return;
      if(frame.kind==='water'){
        const w=frame.weight,sway=Math.sin(frame.phase)*w;
        const [arm,elbow,hand]=joints[1];
        aim(arm,elbow,-.23,-.85+.48*w,.32+.30*w);
        aim(elbow,hand,.05,-.35+.46*w,.68);
        can.setPosition(hand.getPosition());
        tilt.setFromEulerAngles(10+44*w+4*sway,6*sway,0);
        can.setRotation(q.mul2(avatar.getRotation(),tilt));
        stream.enabled=w>.36;
        if(stream.enabled){
          const tip=nozzle.getPosition();
          const length=Math.max(.01,tip.y-avatar.getPosition().y-.16);
          stream.setPosition(tip.x,tip.y-length/2,tip.z);
          stream.setEulerAngles(0,0,0);
          stream.setLocalScale(.018*w,length,.018*w);
        }
        return;
      }
      if(frame.kind==='garden'){
        const w=frame.weight,p=frame.phase;
        const work=['replant','harvest'].includes(frame.actionId);
        for(let i=0;i<2;i++){
          const sign=i===0?1:-1,[arm,elbow,hand,thigh,knee,foot]=joints[i];
          const pulse=Math.sin(p+i*Math.PI)*w;
          aim(arm,elbow,sign*.24,-.85+(work?.12:.32)*w,.16+(.32+.06*pulse)*w);
          aim(elbow,hand,sign*.08,work?-.65+.14*pulse:-.12+.18*pulse,.42+.26*w);
          if(work){aim(thigh,knee,sign*.10,-1,.42*w);aim(knee,foot,0,-1,-.65*w);}
        }
        return;
      }
      // After pitching the root into the lane, local +Y points forward.
      // Upper arm and forearm follow different arcs on catch and recovery.
      const wet=Math.min(1,Math.max(0,frame.pitch/70));
      for(let i=0;i<2;i++){
        const sign=i===0?1:-1,p=frame.stroke*2.9+i*Math.PI;
        const reach=Math.cos(p),pull=Math.sin(p);
        const [arm,elbow,hand,thigh,knee,foot]=joints[i];
        if(['rest','float','chat'].includes(frame.mode)){
          const t=frame.stroke,sweep=Math.sin(1.7*t+i*.5),drift=Math.cos(1.1*t);
          const float=frame.mode==='float',chat=frame.mode==='chat';
          const talk=chat&&i===1?Math.max(0,Math.sin(t))**2:0;
          const weight=frame.blend??1;
          // Easy sculling at the rim, relaxed outboard palms on the back,
          // and alternating one-handed conversation beats.
          aim(arm,elbow,sign*(.1+weight*(float?.37:.12)), -1,
            .1+weight*(float?-.12:.12+.08*sweep+.54*talk));
          aim(elbow,hand,sign*(float?.17:-.23),-.85+weight*(float?0:.78+.7*talk),
            .28+weight*(float?-.30+.06*drift:.38+.07*sweep));
          aim(thigh,knee,sign*.08,-1,.1+weight*(float?-.06:.13+.08*drift));
          aim(knee,foot,0,-1,-.15+weight*(float?.11:-.12+.05*sweep));
          continue;
        }
        if(frame.mode&&!frame.jump){
          // Blend the catch into a narrow scull before rising. Keep the
          // wrists close to the shoulders at the end of a run and on turns.
          const drive=frame.mode==='travel'?Math.min(1,Math.max(0,(frame.pitch-9)/61)):0;
          const scull=frame.mode==='hold'?0:Math.sin(p*.6);
          const kick=Math.sin(2*p+i*Math.PI)*drive;
          const a=drive*reach-(1-drive),b=drive*.88*pull+.1;
          aim(arm,elbow,sign*(.04+.11*drive),a,b);
          aim(elbow,hand,-sign*.06,drive*Math.cos(p-.7)-.75*(1-drive),
            drive*.8*Math.sin(p-.7)+(1-drive)*(.28+.1*scull));
          aim(thigh,knee,sign*.04,-1,.10+.19*kick);
          aim(knee,foot,0,-1,-.15+.18*kick);
          continue;
        }
        if(frame.jump){
          const {bend,lift}=frame.jump;
          aim(arm,elbow,sign*.32,-.9+1.7*lift,-.4*bend+.42*lift);
          aim(elbow,hand,sign*.12,-.82+1.65*lift,.35);
          aim(thigh,knee,sign*.12,-1,.9*bend);
          aim(knee,foot,0,-1,-.95*bend);
          continue;
        }
        aim(arm,elbow,sign*(.36+.42*(1-reach*reach)),wet*reach-(1-wet)*.75,
          wet*.60*pull+.32*(1-wet));
        aim(elbow,hand,sign*(.12-.26*pull),wet*Math.cos(p-.45),
          .73*Math.sin(p-.45)+.49*(1-wet));
        aim(thigh,knee,sign*.10,-1,.30*Math.sin(2*p+i*Math.PI));
        aim(knee,foot,0,-1,-.18+.31*Math.sin(2*p+i*Math.PI-.55));
      }
    }
  };
}
