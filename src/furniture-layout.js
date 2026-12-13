/** F0 headless placement transaction; F1 UI will call this after safe preview. */
import {FURNITURE_CATALOG,furnitureProvenance,instanceRect,restoreFurnitureWorld,
  furnitureObstacles,furnitureActionApproach,requiresKitchenStandingFloor} from './furniture-catalog.js';
import {ACTOR_RADIUS,isWalkable,findPath} from './navigation.js';
import {BUILD_STEP,isCompactConstruction,constructionWallSegments,starterShellOffset,constructionOpeningEdgeIds} from './construction.js';
import {BED_SLOTS} from './bed-layout.js';
import {furniturePoint} from './furniture-transform.js';
import {musicListeningSpots,chooseMusicListeningSpot} from './music-listening.js';
import {diningSeatMatches,diningSeatApproach,isPermittedDiningTuck} from './dining.js';
import {MOUNTED_LIGHTS,mountedAnchorAt,lightingMountPose} from './mounted-lighting.js';

import {isWindowPanel,quoteWindowMount} from './window-mount.js';
import {meshyFurnitureFit,meshyFurnitureSpec,meshyFurnitureDisplaySku,meshyStarterFurnitureSku} from './meshy-furniture-policy.js';
import {placeableObstacle,furnitureSupportModel,supportDescendants,supportAncestors} from './furniture-attachments.js';

const validPose=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z)&&[0,90,180,270].includes(p.yaw);
// Occupied edges are independent of the padded navigation obstacles. Fit the
// eight measured asset corners once in model space, then apply instance yaw.
const fitted=new Map(),epsilon=.001;
function assetFootprint(item){
  const sku=meshyFurnitureDisplaySku(item.itemDefinitionId)||
    (furnitureProvenance(item)==='starter'?meshyStarterFurnitureSku(item.prefabId):null);
  const spec=meshyFurnitureSpec(sku);
  if(!spec||spec.prefabId!==item.prefabId)return null;
  if(fitted.has(sku))return fitted.get(sku);
  const fit=meshyFurnitureFit(sku);
  if(!fit||fit.mount!=='floor')return null;
  const {min,max}=spec.bounds,{offset,scale}=fit;
  const yaw=fit.rotationY*Math.PI/180,c=Math.cos(yaw),s=Math.sin(yaw);
  const xs=[],zs=[];
  for(const a of [min[0],max[0]])for(const b of [min[1],max[1]])for(const d of [min[2],max[2]]){
    const x=a*scale.x,z=fit.rotationX===-90?-b*scale.y:d*scale.z;
    xs.push(offset.x+c*x+s*z);zs.push(offset.z-s*x+c*z);
  }
  const rect={minX:Math.min(...xs),maxX:Math.max(...xs),minZ:Math.min(...zs),maxZ:Math.max(...zs)};
  fitted.set(sku,rect);
  return rect;
}
export function furnitureSolidBounds(item){
  const def=FURNITURE_CATALOG[item?.prefabId];
  if(!def||def.walkThrough||!validPose(item))return null;
  return instanceRect(item,placeableObstacle(item)||assetFootprint(item)||def.footprint);
}
const overlapOn=(a,b,k)=>Math.min(a['max'+k],b['max'+k])-Math.max(a['min'+k],b['min'+k]);
const penetrates=(a,b)=>overlapOn(a,b,'X')>epsilon&&overlapOn(a,b,'Z')>epsilon;

// These are the visible structural faces, even with cutaway walls. On the
// original unedited north/west runs the continuous baseboard protrudes.
const starterLines={west:-4.97,east:14.25,north:-4.34,south:4.34};
// A native compact front gate contains the portal in its middle cell.
// Keep the full aperture clear at the wall and extend the standing area
// around every possible crossing point in that cell by one body radius.
function compactDoorInsets(state,segments){
  const front=new Map(segments.filter(w=>w.starterSide==='north').map(w=>[w.id,w.i]));
  const insets=new Map();
  for(const {type,edgeIds} of state.openings){
    if(type!=='door'||edgeIds.length!==3||!edgeIds.every(id=>front.has(id)))continue;
    const [left,middle,right]=[...edgeIds].sort((a,b)=>front.get(a)-front.get(b));
    if(front.get(left)+1!==front.get(middle)||front.get(middle)+1!==front.get(right))continue;
    const inset=Math.max(0,BUILD_STEP-ACTOR_RADIUS);
    insets.set(left,{left:inset});insets.set(right,{right:inset});
  }
  return insets;
}
function boundary(state){
  const open=constructionOpeningEdgeIds(state,['door','arch']);
  const edited=new Set([...(state?.starterRemoved||[]),...constructionOpeningEdgeIds(state)]
    .filter(id=>id.startsWith('starter:')).map(id=>id.split(':')[1]));
  const compact=isCompactConstruction(state),segments=constructionWallSegments(state);
  const insets=compact?compactDoorInsets(state,segments):null;
  const lines=compact?null:Object.fromEntries(Object.entries(starterLines).map(([side,line])=>
    [side,line+starterShellOffset(state,side)]));
  const walls=[];
  for(const {id,axis,i,j,starterSide:side} of segments){
    const vertical=axis==='v',start=(vertical?j:i)*BUILD_STEP;
    const at=side&&!compact?lines[side]:(vertical?i:j)*BUILD_STEP;
    const portal=open.has(id);
    // Reserve enough floor for a resident to stand inside a doorway.
    const half=(side ? .08 : .07)+(portal ? ACTOR_RADIUS*2 : 0);
    const trim=!compact&&!edited.has(side)&&(side==='north'||side==='west') ? .135 : 0;
    const min=at-half,max=at+half+trim;
    const inset=insets?.get(id);
    if(inset)walls.push({portal,axis:'Z',minZ:at-.08,maxZ:at+.08,minX:start,maxX:start+BUILD_STEP});
    walls.push({portal,axis:vertical?'X':'Z',...(vertical
      ?{minX:min,maxX:max,minZ:start,maxZ:start+BUILD_STEP}
      :{minZ:min,maxZ:max,minX:start+(inset?.left??0),maxX:start+BUILD_STEP-(inset?.right??0)})});
  }
  return {walls,floors:state?.legacy===false?new Set(state.floorCells):null};
}
function onFloor(b,floors){
  if(!floors)return b.minX>=-5-epsilon&&b.maxX<=14.25+epsilon&&
    b.minZ>=-4.325-epsilon&&b.maxZ<=4.325+epsilon;
  const cell=p=>Math.floor(p/BUILD_STEP);
  for(let i=cell(b.minX+epsilon);i<=cell(b.maxX-epsilon);i++)
    for(let j=cell(b.minZ+epsilon);j<=cell(b.maxZ-epsilon);j++)
      if(!floors.has(i+','+j))return false;
  return true;
}

/** Project the unrounded gesture. Keep the editor grid away from contact.
 * A previously captured face has a small release band to absorb touch jitter.
 * A support plane has its own local coordinates and always takes precedence. */
export function projectFurniturePose(world,item,raw,grid,previous=null){
  if(!item||!validPose(grid)||grid.support||!Number.isFinite(raw?.x)||!Number.isFinite(raw?.z))return grid;
  const b=furnitureSolidBounds({...item,support:null,x:raw.x,z:raw.z,yaw:grid.yaw});
  if(!b)return grid;
  const best={};
  function offer(k,delta,priority){
    const axis=k.toLowerCase(),value=raw[axis]+delta;
    const held=previous?.yaw===grid.yaw&&Math.abs(previous[axis]-value)<1e-6;
    if(Math.abs(delta)>(held ? .17 : .14))return;
    const score=priority+Math.abs(delta)-(held ? .035 : 0);
    if(!best[axis]||score<best[axis].score||score===best[axis].score&&value<best[axis].value)
      best[axis]={score,value};
  }
  function consider(other,k,wall){
    const cross=k==='X'?'Z':'X';
    if(overlapOn(b,other,cross)<=epsilon)return;
    const delta=other['max'+k]<=b['max'+k]?other['max'+k]-b['min'+k]:other['min'+k]-b['max'+k];
    if(Math.abs(delta)>.17)return;
    offer(k,delta,wall?0:1);
    if(!wall&&Math.abs(delta)<=.14){
      for(const edge of ['min','max'])offer(cross,other[edge+cross]-b[edge+cross],2);
    }
  }
  for(const wall of boundary(world.construction).walls)if(!wall.portal)consider(wall,wall.axis,true);
  const furniture=world.furniture||world;
  const members=item.instanceId?supportDescendants(furniture,item.instanceId):null;
  for(const other of furniture.instances){
    if(other.location!=='home'||other.support||members?.has(other.instanceId))continue;
    const solid=furnitureSolidBounds(other);
    if(solid){consider(solid,'X',false);consider(solid,'Z',false);}
  }
  return {...grid,x:best.x?.value??grid.x,z:best.z?.value??grid.z};
}
/** Atomic and nonmutating. Busy/queued resources are supplied by the caller. */
export function proposeFurnitureMove(world,instanceId,pose,options={}){
  const {lockedInstanceIds=[],residents=[],construction=null,outdoors=null}=options;
  if(construction?.schema===2&&!isCompactConstruction(construction))
    return {ok:false,reason:'compact-construction-context'};
  const source=world?.furniture?.instances?world.furniture:world;
  if(!source||!Array.isArray(source.instances)||!validPose(pose))
    return {ok:false,reason:'invalid-pose'};
  const index=source.instances.findIndex(i=>i.instanceId===instanceId&&i.location==='home');
  if(index<0)return {ok:false,reason:'missing-instance'};
  const supported=furnitureSupportModel.move(source,instanceId,pose,options);
  if(!supported.ok)return supported;
  const original=source.instances[index];
  if(isWindowPanel(original.itemDefinitionId)){
    const q=quoteWindowMount(construction,source,original.itemDefinitionId,pose,instanceId);
    if(!q.ok)return q;
    return {ok:true,world:restoreFurnitureWorld({...source,revision:source.revision+1,
      instances:source.instances.map((x,i)=>i===index?{...x,mount:q.mount,
        x:q.pose.x,z:q.pose.z,yaw:q.pose.yaw}:x)})};
  }
  if(MOUNTED_LIGHTS[original.itemDefinitionId]){
    const mount=mountedAnchorAt(construction,original.itemDefinitionId,pose.x,pose.z);
    const lightPose=mount&&lightingMountPose(construction,original.itemDefinitionId,mount);
    if(!lightPose)return {ok:false,reason:'missing-light-mount'};
    if(source.instances.some(x=>x.instanceId!==instanceId&&x.location==='home'&&
      MOUNTED_LIGHTS[x.itemDefinitionId]&&
      Math.hypot(x.x-lightPose.x,x.z-lightPose.z)<.55))
      return {ok:false,reason:'light-mount-occupied'};
    return {ok:true,world:restoreFurnitureWorld({...source,revision:source.revision+1,
      instances:source.instances.map((x,i)=>i===index?{...x,mount,
        x:lightPose.x,z:lightPose.z,yaw:lightPose.yaw}:x)})};
  }
  const candidate=restoreFurnitureWorld({...supported.world,revision:source.revision+1});
  if(candidate.instances[index]?.x!==pose.x||
    candidate.instances[index]?.z!==pose.z||
    candidate.instances[index]?.yaw!==pose.yaw)return {ok:false,reason:'invalid-pose'};
  const target=candidate.instances[index];
  const nav=construction?{furniture:candidate,construction,...(outdoors?{outdoors}:{})}:candidate;
  const byId=new Map(candidate.instances.map(i=>[i.instanceId,i]));
  const boxes=furnitureObstacles(candidate).map(box=>{
    const item=byId.get(box.instanceId);
    // Keep motion envelopes (e.g. open fridge door) at full size.
    return box.id===item.prefabId?{...box,...furnitureSolidBounds(item),envelope:box}:box;
  });
  function conflict(a,b){
    // A chair needs its original pull-in clearance, even when the visible
    // cushion is smaller. Only the approved front-facing tuck can share it.
    if(a.id==='chair'&&b.id==='diningtable'||b.id==='chair'&&a.id==='diningtable')
      return (penetrates(a,b)||penetrates(a.envelope,b.envelope))&&
        !isPermittedDiningTuck(candidate,a.instanceId,b.instanceId);
    return penetrates(a,b);
  }
  const members=supportDescendants(candidate,instanceId),ancestors=supportAncestors(candidate,instanceId);
  const {walls,floors}=boundary(construction);
  for(const b of boxes){
    if(!members.has(b.instanceId))continue;
    if(!onFloor(b,floors))return {ok:false,reason:'room-bounds'};
    const wall=walls.find(w=>penetrates(b,w));
    if(wall)return {ok:false,reason:wall.portal?'blocked-opening':'wall'};
    if(boxes.some(other=>!members.has(other.instanceId)&&!ancestors.has(other.instanceId)&&
      !(byId.get(b.instanceId).support&&byId.get(other.instanceId).support)&&conflict(b,other)))
      return {ok:false,reason:'collision'};
  }
  // Unlike H2 1.2u, a green shop preview cannot knowingly place a music
  // station against every wall/obstacle with no walkable listening side.
  if(target.prefabId==='music'&&!musicListeningSpots(candidate,instanceId).length)
    return {ok:false,reason:'unreachable-music'};
  // A chair tucked into a dining table is reached from its walkable side.
  // Other seating and all utility furniture preserve their ordinary front slot.
  const diningTables=target.prefabId==='chair'
    ?candidate.instances.filter(table=>table.prefabId==='diningtable'&&
      table.location==='home'&&diningSeatMatches(candidate,table.instanceId,instanceId))
    :[];
  const diningPoint=diningTables.length
    ?diningTables.map(t=>diningSeatApproach(nav,t.instanceId,instanceId))
      .find(Boolean)||null:null;
  const targetAction=FURNITURE_CATALOG[target.prefabId].actionId;
  const targetApproach=diningTables.length?diningPoint:
    furnitureActionApproach(requiresKitchenStandingFloor(targetAction)?nav:candidate,targetAction,instanceId);
  // Placement and dispatch consume the same floor-supported approach. Do
  // not move, erase or resize any pre-existing saved appliance.
  if(requiresKitchenStandingFloor(targetAction)&&construction?.schema===1&&!targetApproach)
    return {ok:false,reason:'kitchen-floor-support'};
  // Protect existing accessible work positions as well as the new one.
  // An old inaccessible appliance must not veto an unrelated edit.
  const before=construction?{...nav,furniture:source}:source;
  for(const item of candidate.instances){
    const action=FURNITURE_CATALOG[item.prefabId].actionId;
    if(item.location!=='home'||!requiresKitchenStandingFloor(action))continue;
    const goal=furnitureActionApproach(nav,action,item.instanceId);
    if(!goal)continue;
    const moved=members.has(item.instanceId);
    if(!moved&&!isWalkable(goal.x,goal.z,before))continue;
    if(!isWalkable(goal.x,goal.z,nav))return {ok:false,reason:'unreachable-kitchen'};
    if(moved&&residents.some(person=>Number.isFinite(person?.x)&&Number.isFinite(person.z)&&
      !findPath(person,goal,nav)))return {ok:false,reason:'unreachable-kitchen'};
  }
  // Moving a table must not create an overlapping dining pair with no side access.
  // Standalone tables and non-overlapping chairs retain their existing placement rules.
  const tuckedSeats=target.prefabId==='diningtable'
    ?candidate.instances.filter(chair=>chair.location==='home'&&chair.prefabId==='chair'&&
      isPermittedDiningTuck(candidate,instanceId,chair.instanceId))
      .map(chair=>diningSeatApproach(nav,instanceId,chair.instanceId))
    :[];
  if(tuckedSeats.some(point=>!point))return {ok:false,reason:'unreachable-seat'};
  // Sitting needs a real clear interaction slot, not just a renderable mesh.
  if(['chair','armchair','floorlamp','mirror','dresser','wardrobe'].includes(target.prefabId)){
    const approach=targetApproach;
    if(!approach||!isWalkable(approach.x,approach.z,nav))
      return {ok:false,reason:'unreachable-seat'};
  }
  for(const person of residents){
    if(!person||!Number.isFinite(person.x)||!Number.isFinite(person.z))continue;
    if(!isWalkable(person.x,person.z,nav))return {ok:false,reason:'resident-blocked'};
    // A purchased hobby station must keep a reachable real interaction slot.
    if(target.prefabId==='bookcase'){
      const reading=furnitureActionApproach(candidate,'hobby',instanceId);
      if(!reading||!findPath(person,reading,nav))
        return {ok:false,reason:'unreachable-bookcase'};
    }
    if(target.prefabId==='music'&&!chooseMusicListeningSpot(candidate,person,instanceId))
      return {ok:false,reason:'unreachable-music'};
    if(['chair','armchair','floorlamp','mirror','dresser','wardrobe'].includes(target.prefabId)){
      const sitting=targetApproach;
      if(!sitting||!findPath(person,sitting,nav))
        return {ok:false,reason:'unreachable-seat'};
    }
    if(tuckedSeats.some(point=>!findPath(person,point,nav)))
      return {ok:false,reason:'unreachable-seat'};
    // A moved television must retain a real approach to its own screen.
    if(target.prefabId==='tv'){
      const watching=furnitureActionApproach(candidate,'tv',instanceId);
      if(!watching||!findPath(person,watching,nav))
        return {ok:false,reason:'unreachable-tv'};
    }
    // Either sleeping side must remain reachable for essential self-care.
    if(!Object.values(BED_SLOTS).some(slot=>construction
      ?findPath(person,furniturePoint(candidate,'bed',slot.approach),nav)
      :findPath(person,furniturePoint(candidate,'bed',slot.approach),candidate)))
      return {ok:false,reason:'unreachable-bed'};
    for(const action of ['fridge','shower','toilet','sofa']){
      const goal=furnitureActionApproach(candidate,action);
      if(goal&&!findPath(person,goal,nav))
        return {ok:false,reason:'unreachable-'+action};
    }
  }
  return {ok:true,world:candidate};
}
