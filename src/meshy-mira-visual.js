import {createNativeKitchenMotion,hasFittedCookware,nativeStandingKitchenPrefab} from './a5-kitchen-motion.mjs';
import {washProfileForSku} from './wash-workspace.mjs';
import {createOutdoorMotion} from './outdoor-character-motion.js';
import {bedSkinSupport,placeBedSkin} from './meshy-bed-runtime.js';
import {MIRA_MESHY_URL,miraHasClips,miraClipFor,
  miraMeshPlacement,canShowMiraMeshy} from './meshy-mira-policy.js?v=1.2q-tv1';
import {MIRA_SOFA_CLIP,MIRA_SOFA_DURATION,miraSofaClipTime,miraSofaOffset}
  from './meshy-mira-sofa.js';
import {MIRA_SLEEP_CLIP,MIRA_SLEEP_DURATION,miraBedPose,createMiraBedController}
  from './meshy-mira-bed.js';
import {createMeshyFridgeController} from './meshy-fridge-runtime.js';
import {createMeshyShowerController,meshyShowerPose,showerWalkClipTime}
  from './meshy-shower-runtime.js';
import {hasToiletSitClip,meshyToiletPose} from './meshy-toilet-pose.js';
import {createMeshyHugController} from './meshy-hug-runtime.js';
import {createMeshyKissController} from './meshy-kiss-runtime.js';
import {createMeshyReadingController} from './meshy-reading-runtime.js?v=1.2t';
import {createMeshyMusicController} from './meshy-music-runtime.js';
import {createMeshyPaintingController} from './meshy-painting-runtime.js';

import {createSkinnedSeatController} from './meshy-seat-runtime.js';
import {MESHY_SEAT_RIG_PROFILE,playLegacyClipImmediately,sampleLegacyWalk} from './meshy-visual-policy.js?v=1.2q';
// Both GLBs use the same Mixamo bone names. These ankle-to-sole distances
// come from Mira's skinned shoes in the last frame of Look_Back_and_Sit.
const miraSeatProfile={...MESHY_SEAT_RIG_PROFILE,soleDrops:[.13940,.14058]};

/** Read undeformed geometry AABBs, never pose-dependent meshInstance.aabb.
 * The validated female GLB has one original skinned mesh.
 */
export function miraStaticSourceBounds(renderRoot){
  let min=null,max=null;
  for(const component of renderRoot.findComponents('render')){
    for(const instance of component.meshInstances||[]){
      const bounds=instance.mesh?.aabb;
      if(!bounds?.getMin||!bounds?.getMax)continue;
      const lo=bounds.getMin(),hi=bounds.getMax();
      if(!min){min={x:lo.x,y:lo.y,z:lo.z};max={x:hi.x,y:hi.y,z:hi.z};}
      else for(const axis of ['x','y','z']){
        min[axis]=Math.min(min[axis],lo[axis]);
        max[axis]=Math.max(max[axis],hi[axis]);
      }
    }
  }
  if(!min)throw Error('Mira GLB has no static mesh bounds');
  return {min,max};
}

/** Production Mira renderer: cosmetic only and separately fail-safe from Alex.
 * The existing avatar controls motion and sofa seat root; the authored
 * female sitting clip drives ONLY the skinned pose with X/Z motion removed.
 */
export function createMiraMeshyVisual({pc,app,rig,fridgeLayout=null,partnerAvatar=null,onStatus=()=>{}}){
  const preserved=new Set([rig.selected,rig.snack,rig.book,rig.showerWrap]);
  const legacyRenderers=rig.avatar.findComponents('render')
    .filter(component=>!preserved.has(component.entity));
  const state={ready:false,status:'loading',error:null,
    root:null,model:null,clip:null,visible:false,base:null,
    seatRuntime:null,sofaReady:false,sofaOffset:{x:0,z:0},sofaRelease:null,
    bedReady:false,bedRuntime:null,fridgeRuntime:null,readingRuntime:null,musicRuntime:null,kitchenRuntime:null,paintingRuntime:null,cookBaseTargetId:null,
    showerRuntime:null,hugRuntime:null,walkDuration:0,toiletReady:false};
  function attach(asset){
    const model=asset.resource.instantiateRenderEntity();
    const root=new pc.Entity('Meshy Mira visual');
    app.root.addChild(root);
    root.addChild(model);
    try{
      const base=miraMeshPlacement(miraStaticSourceBounds(model));
      model.setLocalScale(base.scale,base.scale,base.scale);
      model.setLocalPosition(base.x,base.y,base.z);
      model.addComponent('anim',{activate:true});
      const clips=(asset.resource.animations||[]).map(item=>item.resource);
      if(!miraHasClips(clips.map(clip=>clip.name)))
        throw Error('Missing required female Meshy clips');
      state.walkDuration=clips.find(clip=>clip.name==='Walking_Woman')?.duration||0;
      const sourceSeat=clips.find(clip=>clip.name===MIRA_SOFA_CLIP);
      // The audited pelvis curve is tied to this exact source clip duration.
      // Future model replacements retain legacy sofa until re-audited.
      state.sofaReady=Number.isFinite(sourceSeat?.duration)&&
        Math.abs(sourceSeat.duration-MIRA_SOFA_DURATION)<.04;
      state.toiletReady=state.walkDuration>0&&hasToiletSitClip(clips,'mira');
      const sleep=clips.find(clip=>clip.name===MIRA_SLEEP_CLIP);
      const bedClipsReady=state.sofaReady&&Number.isFinite(sleep?.duration)&&
        Math.abs(sleep.duration-MIRA_SLEEP_DURATION)<.04;
      for(const clip of clips)model.anim.assignAnimation(
        clip.name,clip,undefined,1,
        !['Hand_on_Hip_Gesture','Lie_Down_Hands_Spread',
          'Look_Back_and_Sit','Sit_to_Stand_Transition_F',
          'Step_to_Sit_Transition','Wave_for_Help_1',MIRA_SLEEP_CLIP].includes(clip.name)
      );
      playLegacyClipImmediately(model.anim.baseLayer,'Idle_7');
      model.anim.playing=false;
      rig.avatar.addChild(root);
      if(model.findByName)try{
        state.seatRuntime=createSkinnedSeatController({
          pc,model,avatar:rig.avatar,profile:miraSeatProfile,footIK:false,footPlant:true
        });
      }catch(error){console.warn('Mira seat foot contact unavailable',error);}

      // Female bed inherits the same mattress slot/path as the procedural
      // controller; source 'sleep' is an original authored lying animation.
      // Guard the post-Anim absolute hip quaternion to avoid double reclining.
      if(bedClipsReady&&pc.Script&&model.findByName){
        try{
          const bed=createMiraBedController({pc,model});
          if(bed.ready){
            if(!model.script)model.addComponent('script');
            class MiraBedPostUpdate extends pc.Script{
              static scriptName='blinsMiraBedPostUpdate';
              postUpdate(){bed.apply();}
            }
            model.script.create(MiraBedPostUpdate);
            state.bedRuntime=bed;
            state.bedReady=true;
          }
        }catch(error){
          state.bedReady=false;state.bedRuntime=null;
          console.warn('Mira bed skin unavailable',error);
        }
      }
      // Reuse the tested right-arm/fridge-prefab controller also used by
      // Alex. Separate instance, skinned hand prop and post-Anim script:
      // no sharing resident bones, snacks or game state.
      try{
        if(pc.Script&&model.findByName){
          const fridge=createMeshyFridgeController({
            pc,model,avatar:rig.avatar,resident:'Mira',
            layout:fridgeLayout||undefined
          });
          if(fridge.ready){
            if(!model.script)model.addComponent('script');
            class MiraFridgePostUpdate extends pc.Script{
              static scriptName='blinsMiraFridgePostUpdate';
              postUpdate(){fridge.apply();}
            }
            model.script.create(MiraFridgePostUpdate);
            state.fridgeRuntime=fridge;
          }
        }
      }catch(error){
        state.fridgeRuntime=null;
        console.warn('Mira fridge skin unavailable',error);
      }
      // The entire rig.avatar, including this child Meshy root, is hidden
      // whenever the game's opaque showerPrivacy enclosure is active.
      // Wash overlays run behind that mask; only clothed walk-in/out is visible.
      try{
        if(pc.Script&&model.findByName&&state.walkDuration>0){
          const shower=createMeshyShowerController({pc,model});
          if(shower.ready){
            if(!model.script)model.addComponent('script');
            class MiraShowerPostUpdate extends pc.Script{
              static scriptName='blinsMiraShowerPostUpdate';
              postUpdate(){shower.apply();}
            }
            model.script.create(MiraShowerPostUpdate);
            state.showerRuntime=shower;
          }
        }
      }catch(error){
        state.showerRuntime=null;
        console.warn('Mira shower skin unavailable',error);
      }
      // Independent pair-contact pose overlay, post-Anim and visual-only.
      try{
        if(pc.Script&&model.findByName&&partnerAvatar){
          const hug=createMeshyHugController({pc,model,
            avatar:rig.avatar,partnerAvatar});
          if(hug.ready){
            if(!model.script)model.addComponent('script');
            class MiraHugPostUpdate extends pc.Script{
              static scriptName='blinsMiraHugPostUpdate';
              postUpdate(){hug.apply();}
            }
            model.script.create(MiraHugPostUpdate);
            state.hugRuntime=hug;
          }
        }
      }catch(error){
        state.hugRuntime=null;
        console.warn('Mira hug rig unavailable',error);
      }
      try{
        if(pc.Script&&model.findByName){
          const kiss=createMeshyKissController({pc,model});
          if(kiss.ready){
            if(!model.script)model.addComponent('script');
            class MiraKissPostUpdate extends pc.Script{
              static scriptName='blinsMiraKissPostUpdate';
              postUpdate(){kiss.apply();}
            }
            model.script.create(MiraKissPostUpdate);
            state.kissRuntime=kiss;
          }
        }
      }catch(error){state.kissRuntime=null;console.warn('Mira kiss rig unavailable',error);}
      // H1: rigged book + two-hand post-Anim motion, without changing gameplay.
      // A missing joint or Script support retains the procedural H1 fallback.
      try{
        const reading=createMeshyReadingController({
          pc,model,avatar:rig.avatar,resident:'Mira'
        });
        if(reading.ready&&pc.Script){
          if(!model.script)model.addComponent('script');
          class MiraReadingPostUpdate extends pc.Script{
            static scriptName='blinsMiraReadingPostUpdate';
            postUpdate(){reading.apply();}
          }
          model.script.create(MiraReadingPostUpdate);
          state.readingRuntime=reading;
        }
      }catch(error){console.warn('Mira reading rig unavailable',error);}
      try{
        const outdoor=createOutdoorMotion({pc,model,avatar:rig.avatar});
        if(outdoor){
          if(!model.script)model.addComponent('script');
          class OutdoorPostUpdate extends pc.Script{
            static scriptName='blinsMiraOutdoorPostUpdate';
            postUpdate(){outdoor.apply();}
          }
          model.script.create(OutdoorPostUpdate);
          state.outdoorRuntime=outdoor;
        }
      }catch(error){console.warn('Outdoor character motion unavailable',error);}
      try{
        const music=createMeshyMusicController({pc,model});
        if(music.ready&&pc.Script){
          if(!model.script)model.addComponent('script');
          class MiraMusicPostUpdate extends pc.Script{
            static scriptName='blinsMiraMusicPostUpdate';
            postUpdate(){music.apply();}
          }
          model.script.create(MiraMusicPostUpdate);
          state.musicRuntime=music;
        }
      }catch(error){console.warn('Mira music pose unavailable',error);}
      // H5a: use the same post-Anim mechanism as reading/dining, but with
      // a dedicated right-wrist paintbrush and a physical canvas target.
      try{
        const kitchen=createNativeKitchenMotion(pc,model,rig.avatar);
        if(kitchen.ready&&pc.Script){
          if(!model.script)model.addComponent('script');
          class KitchenPostUpdate extends pc.Script{
            static scriptName='blinsMiraKitchenPostUpdate';
            postUpdate(){kitchen.apply();}
          }
          model.script.create(KitchenPostUpdate);state.kitchenRuntime=kitchen;
        }
      }catch(error){console.warn('Native kitchen motion unavailable',error);}
      try{
        const painting=createMeshyPaintingController({pc,model,avatar:rig.avatar});
        if(painting.ready&&pc.Script){
          if(!model.script)model.addComponent('script');
          class MiraPaintingPostUpdate extends pc.Script{
            static scriptName='blinsMiraPaintingPostUpdate';
            postUpdate(){painting.apply();}
          }
          model.script.create(MiraPaintingPostUpdate);
          state.paintingRuntime=painting;
        }
      }catch(error){console.warn('Mira painting rig unavailable',error);}
      root.enabled=false;
      Object.assign(state,{ready:true,status:'ready',root,model,clip:'Idle_7',base});
      onStatus('ready');
    }catch(error){root.destroy();throw error;}
  }
  const asset=new pc.Asset('LifeSim Meshy Mira','container',{url:MIRA_MESHY_URL});
  app.assets.add(asset);
  asset.ready(()=>{
    try{attach(asset);}
    catch(error){
      state.status='error';state.error=String(error?.message||error);
      onStatus('error',state.error);
    }
  });
  asset.once('error',error=>{
    state.status='error';state.error=String(error?.message||error);
    onStatus('error',state.error);
  });
  app.assets.load(asset);

  return {
    // Opt-in QA displays facts from actual runtime post-Anim bone rotations,
    // not only an eligible social receipt / movement between residents.
    get hugStatus(){return {modelReady:state.ready,visible:state.visible,
      controllerReady:Boolean(state.hugRuntime?.ready),
      ...(state.hugRuntime?.status?.()||{})};},
    get kissStatus(){return {modelReady:state.ready,visible:state.visible,
      controllerReady:Boolean(state.kissRuntime?.ready),
      ...(state.kissRuntime?.status?.()||{})};},
    get moodHead(){return state.visible?state.model?.findByName('mixamorig:Head')??null:null;},
    get storageRig(){return state.ready&&state.visible&&state.model?{model:state.model,base:rig.avatar,native:true}:null;},
    get ready(){return state.ready;},
    get status(){return state.status;},
    get error(){return state.error;},
    update({preferred=false,paused=false,walking=false,dryWalk=null,social=null,actionId=null,
      sofaBusy=false,sofaWeight=0,seat=null,dt=0,hugFrame=null,kissFrame=null,
      bedBusy=false,bedFrame=null,platformBed=false,bedProgress=0,
      showerBusy=false,showerFrame=null,
      toiletBusy=false,toiletFrame=null,
      fridgeBusy=false,fridgeFrame=null,readingElapsed=null,
      readingStage=null,readingStepElapsed=0,outdoorFrame=null,musicFrame=null,diningFrame=null,paintingFrame=null,kitchenFrame=null,storageContact=false}={}){
      const show=canShowMiraMeshy({
        preferred:preferred&&(!hugFrame?.active||Boolean(state.hugRuntime?.ready))&&
          (!kissFrame?.active||Boolean(state.kissRuntime?.ready)),ready:state.ready,actionId,
        sofaBusy,sofaReady:state.sofaReady,
        bedBusy,bedReady:state.bedReady,showerBusy,
        showerReady:Boolean(state.showerRuntime?.ready),
        fridgeBusy,fridgeReady:Boolean(state.fridgeRuntime?.ready),
        readingReady:Boolean(state.readingRuntime?.ready),
        musicBusy:musicFrame?.phase==='using',musicReady:Boolean(state.musicRuntime?.ready),
        paintingReady:Boolean(state.paintingRuntime?.ready),kitchenReady:Boolean(state.kitchenRuntime?.ready&&kitchenFrame),
        outdoorReady:Boolean(state.outdoorRuntime)&&(actionId==='swim'||['water','garden'].includes(outdoorFrame?.kind)),
        toiletBusy,toiletReady:state.toiletReady
      });
      const support=platformBed?bedSkinSupport('mira',bedFrame):null;
      if(state.root&&(support||state.bedSupported)){
        placeBedSkin(state.root,support);
        state.bedSupported=Boolean(support);
      }
      if(state.visible!==show){
        for(const renderer of legacyRenderers)renderer.enabled=!show;
        if(state.root)state.root.enabled=show;
        state.visible=show;
      }
      if(!show||!state.model){
        state.cookBaseTargetId=null;
        state.readingRuntime?.setFrame(null);
        state.musicRuntime?.setFrame(null);
        state.outdoorRuntime?.setFrame(null);
        state.paintingRuntime?.setFrame(null);state.kitchenRuntime?.setFrame(null);
        state.bedRuntime?.setFrame(null);
        state.hugRuntime?.setFrame(null);
        state.kissRuntime?.setFrame(null);
        state.fridgeRuntime?.setFrame(null);
        state.showerRuntime?.setFrame(null);
        return show;
      }
      // The book is present in travel/take/return frames too. Only the
      // actual seated reading stage may earn XP; this is pure cosmetics.
      state.readingRuntime?.setFrame(readingStage||actionId==='hobby'
        ?{active:true,stage:readingStage||'reading',
          elapsed:Number.isFinite(readingElapsed)?readingElapsed:0,
          stepElapsed:readingStepElapsed}:null,paused);
      state.outdoorRuntime?.setFrame(outdoorFrame);
      state.musicRuntime?.setFrame(actionId==='music'?musicFrame:diningFrame,paused);
      state.paintingRuntime?.setFrame(actionId==='paint'?paintingFrame:null,paused);
      state.kitchenRuntime?.setFrame(kitchenFrame,paused);
      const fittedCooking=Boolean(state.kitchenRuntime?.ready&&kitchenFrame?.kind==='cook'&&
        hasFittedCookware(kitchenFrame.frame?.sku));
      const fittedWash=Boolean(state.kitchenRuntime?.ready&&kitchenFrame?.kind==='wash'&&
        washProfileForSku(kitchenFrame.frame?.sku));
      const fixedKitchenBase=fittedCooking||fittedWash;
      if(!fixedKitchenBase)state.cookBaseTargetId=null;
      state.hugRuntime?.setFrame(hugFrame,paused);
      state.kissRuntime?.setFrame(kissFrame,paused);
      const shower=actionId==='shower'||showerBusy;
      state.showerRuntime?.setFrame(shower?showerFrame:null,paused);
      const fridge=actionId==='fridge'||fridgeBusy;
      state.fridgeRuntime?.setFrame(
        fridgeFrame,paused
      );
      const sofa=actionId==='sofa'||sofaBusy;
      const anim=state.model.anim;
      if(shower){
        // The shared showerSequence owns root x/y/z/yaw, water, mask, wrap
        // and walking distance. This branch only chooses Mira's skinned clip.
        state.bedRuntime?.setFrame(null);
        const phase=meshyShowerPose(showerFrame);
        const gait=phase?.walking===true;
        const target=gait?'Walking_Woman':'Idle_7';
        if(state.clip!==target){
          // Walking time is explicitly scrubbed at speed=0; NEVER leave a
          // timed crossfade pending (0.7j sitting-sleep regression).
          if(gait)playLegacyClipImmediately(anim.baseLayer,target);
          else{
            anim.speed=1;
            anim.baseLayer.transition(target,.16);
          }
          state.clip=target;
        }
        state.sofaRelease=null;
        state.model.setLocalPosition(state.base.x,state.base.y,state.base.z);
        const walkingTime=gait
          ?showerWalkClipTime(phase.gaitMeters,state.walkDuration):null;
        if(walkingTime!==null){
          anim.speed=0;
          anim.playing=true;
          anim.baseLayer.activeStateCurrentTime=walkingTime;
        }else{
          anim.speed=1;
          anim.playing=!paused;
        }
        return true;
      }
      if(actionId==='toilet'||toiletBusy){
        state.bedRuntime?.setFrame(null);
        const pose=meshyToiletPose(toiletFrame,{
          resident:'mira',scale:state.base.scale,walkDuration:state.walkDuration
        });
        if(!pose)return true;
        if(state.clip!==pose.clip){
          playLegacyClipImmediately(anim.baseLayer,pose.clip);
          state.clip=pose.clip;
        }
        state.sofaRelease=null;
        state.model.setLocalPosition(state.base.x+pose.offset.x,
          state.base.y,state.base.z+pose.offset.z);
        if(pose.time!==null){
          anim.speed=0;anim.playing=true;
          anim.baseLayer.activeStateCurrentTime=pose.time;
        }else{anim.speed=1;anim.playing=!paused;}
        return true;
      }
      if(sofa){
        state.bedRuntime?.setFrame(null);
        if(state.clip!==MIRA_SOFA_CLIP){
          playLegacyClipImmediately(anim.baseLayer,MIRA_SOFA_CLIP);
          state.clip=MIRA_SOFA_CLIP;
          state.sofaRelease=null;
        }
        // The source GLB hips move ~40 cm backward; the game already moves
        // the resident to the sofa and rotates her. Cancel only imported
        // horizontal drift. Authored knee and vertical hip bend remain.
        const t=miraSofaClipTime(sofaWeight);
        const offset=miraSofaOffset(sofaWeight,state.base.scale);
        state.sofaOffset=offset;
        state.model.setLocalPosition(state.base.x+offset.x,
          state.base.y,state.base.z+offset.z);
        anim.speed=0;
        anim.playing=true;
        anim.baseLayer.activeStateCurrentTime=t;
        if(seat)state.seatRuntime?.plantGroundedFeet({
          seat,weight:sofaWeight,scale:state.base.scale
        });
        if(kitchenFrame?.kind==='meal')state.kitchenRuntime?.restorePaused?.();
        return true;
      }
      const bedding=actionId==='bed'||bedBusy;
      if(bedding){
        const pose=miraBedPose(bedFrame,bedProgress,state.base.scale);
        state.bedRuntime?.setFrame(pose);
        if(!pose)return true;
        if(state.clip!==pose.clip){
          // Both imported bed clips are explicitly sampled from the game's
          // reversible action progress (anim.speed=0 below). A timed Anim
          // transition also uses the component clock; at speed=0 it never
          // completes and leaves Mira visibly sitting during sleep.
          // End of Look_Back_and_Sit and start of sleep are adjacent seated
          // poses in the audited GLB, so switch them immediately, then sample.
          playLegacyClipImmediately(anim.baseLayer,pose.clip);
          state.clip=pose.clip;
        }
        state.sofaRelease=null;
        state.model.setLocalPosition(state.base.x+pose.offset.x,
          state.base.y+pose.offset.y,state.base.z+pose.offset.z);
        if(pose.time!==null){
          anim.speed=0;
          anim.playing=true;
          anim.baseLayer.activeStateCurrentTime=pose.time;
        }else{
          anim.speed=1;anim.playing=!paused;
        }
        return true;
      }
      state.bedRuntime?.setFrame(null);
      if(fridge){
        // The shared action root already faces the prefab; postUpdate
        // reaches its world-space handle, shelf and mouth from Mira's bones.
        const clip='Idle_7';
        if(state.clip!==clip){
          anim.baseLayer.transition(clip,.20);
          state.clip=clip;
        }
        state.sofaRelease=null;
        state.model.setLocalPosition(state.base.x,state.base.y,state.base.z);
        anim.speed=1;
        anim.playing=!paused;
        return true;
      }
      if(actionId==='hobby'){
        // Audited original Meshy idle plus skeletal book pose; do not invent
        // an imported reading clip or apply unrelated sofa root compensation.
        if(state.clip!=='Idle_7'){
          anim.baseLayer.transition('Idle_7',.20);
          state.clip='Idle_7';
        }
        state.sofaRelease=null;
        state.model.setLocalPosition(state.base.x,state.base.y,state.base.z);
        anim.speed=1;
        anim.playing=!paused;
        return true;
      }
      if(actionId==='paint'&&paintingFrame?.phase==='using'){
        if(state.clip!=='Idle_7'){
          anim.baseLayer.transition('Idle_7',.16);state.clip='Idle_7';
        }
        state.sofaRelease=null;
        state.model.setLocalPosition(state.base.x,state.base.y,state.base.z);
        anim.speed=1;anim.playing=!paused;return true;
      }
      if(actionId==='music'&&musicFrame?.phase==='using'){
         if(state.clip!=='Idle_7'){
           anim.baseLayer.transition('Idle_7',.18);state.clip='Idle_7';
         }
         state.sofaRelease=null;
         const motion=state.musicRuntime?.motion;
         state.model.setLocalPosition(state.base.x+(motion?.hipShift||0),
           state.base.y+(motion?.bodyLift||0),state.base.z);
         anim.speed=1;anim.playing=!paused;
         return true;
       }
      if(storageContact&&!walking&&['dresser','wardrobe'].includes(actionId)){
        // Same deterministic authored idle source on live and cold entry.
        // The shared storage solver runs after both body and furniture.
        const clip='Idle_7',layer=anim.baseLayer;
        if(state.clip!==clip||layer.activeState!==clip||layer.transitioning||layer.activeStateCurrentTime!==0)
          playLegacyClipImmediately(layer,clip);
        state.clip=clip;state.sofaRelease=null;
        state.model.setLocalPosition(state.base.x,state.base.y,state.base.z);
        anim.speed=0;anim.playing=true;layer.activeStateCurrentTime=0;
        return true;
      }
      if(fixedKitchenBase){
        // One already established stable source-pose lifecycle for admitted
        // contact actions. A looping gesture must not move the shoulder
        // workspace underneath either the stove or the wash plate.
        const clip='Idle_7',layer=anim.baseLayer;
        const targetId=fittedCooking?kitchenFrame.frame.targetId:
          'wash:'+kitchenFrame.frame.targetId+':'+kitchenFrame.frame.sku;
        const resetBase=state.cookBaseTargetId!==targetId||state.clip!==clip||
          layer.activeState!==clip||layer.transitioning||layer.activeStateCurrentTime!==0;
        if(resetBase)playLegacyClipImmediately(layer,clip);
        state.clip=clip;state.cookBaseTargetId=targetId;state.sofaRelease=null;
        state.model.setLocalPosition(state.base.x,state.base.y,state.base.z);
        anim.speed=0;anim.playing=true;layer.activeStateCurrentTime=0;
        // This adapter runs after script postUpdate. An immediate clip switch
        // has just evaluated base joints, so finish the same rendered frame
        // with the existing kitchen controller. Steady frames solve only in
        // postUpdate; this late writer restores their owned stance/held pose.
        if(resetBase&&fittedCooking)state.kitchenRuntime.apply();
        state.kitchenRuntime.restorePaused?.();
        return true;
      }
       const clip=['lamp','mirror','dresser','wardrobe','paint','cook','prep','wash'].includes(actionId)&&!walking
        ?'Listening_Gesture'
        :miraClipFor({walking,social:hugFrame?.active?null:social});
      if(state.clip===MIRA_SOFA_CLIP){
        state.sofaRelease={remaining:.2,offset:{...state.sofaOffset}};
      }
      if(state.clip!==clip){
        // Cold pause cannot advance an idle-to-prep crossfade. Evaluate the
        // same selected source clip before the late prep admission/hold.
        if(paused&&clip==='Listening_Gesture'&&state.kitchenRuntime?.ready&&
          nativeStandingKitchenPrefab(kitchenFrame)!==null)
          playLegacyClipImmediately(anim.baseLayer,clip);
        else anim.baseLayer.transition(clip,.20);
        state.clip=clip;
      }
      if(state.sofaRelease){
        const r=state.sofaRelease;
        r.remaining=Math.max(0,r.remaining-
          (Number.isFinite(dt)?Math.max(0,dt):0));
        const w=r.remaining/.2;
        state.model.setLocalPosition(state.base.x+r.offset.x*w,
          state.base.y,state.base.z+r.offset.z*w);
        if(r.remaining===0)state.sofaRelease=null;
      }else{
        state.model.setLocalPosition(state.base.x,state.base.y,state.base.z);
      }
      anim.speed=1;
      anim.playing=!paused;
      if(walking&&dryWalk)sampleLegacyWalk(state,dryWalk);
      // The base-position writer runs even while paused. Restore the held
      // prep pose here as well as after Anim; never depend on event order.
      state.kitchenRuntime?.restorePaused?.();
      return true;
    },
    reset(){
      state.cookBaseTargetId=null;
      if(!state.ready)return;
      playLegacyClipImmediately(state.model.anim.baseLayer,'Idle_7');
      state.model.anim.playing=false;
      state.clip='Idle_7';
      state.sofaOffset={x:0,z:0};
      state.sofaRelease=null;
      state.bedRuntime?.setFrame(null);
      state.musicRuntime?.setFrame(null);
        state.outdoorRuntime?.setFrame(null);
        state.paintingRuntime?.setFrame(null);state.kitchenRuntime?.setFrame(null);
      state.fridgeRuntime?.setFrame(null);
      state.showerRuntime?.setFrame(null);
      state.hugRuntime?.setFrame(null);
        state.kissRuntime?.setFrame(null);
      state.model.anim.speed=1;
      const {base}=state;
      state.model.setLocalPosition(base.x,base.y,base.z);
    }
  };
}
