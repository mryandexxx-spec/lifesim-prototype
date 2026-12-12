import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isWindowPanel} from '../src/window-mount.js';
import {furnitureSupportModel} from '../src/furniture-attachments.js';
import {runInNewContext} from 'node:vm';
import {cameraPlacementPose} from '../src/furniture-placement-preview.js';
import {newFurnitureWorld,FURNITURE_CATALOG,instanceRect} from '../src/furniture-catalog.js';
import {newFurnitureShop,buyMarketItem} from '../src/furniture-shop.js';
const source=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const game=source('../src/game.js'),css=source('../styles.css'),html=source('../index.html');

test('Camera-centered previews always yield visible finite floor pose even without screen ray',()=>{
  assert.deepEqual(cameraPlacementPose({centerX:0,centerZ:0}),{x:0,z:0,yaw:0});
  assert.deepEqual(cameraPlacementPose({centerX:2.33,centerZ:-1.62},{yaw:270}),
    {x:2.25,z:-1.5,yaw:270});
  assert.deepEqual(cameraPlacementPose({centerX:undefined,centerZ:NaN}),{x:0,z:0,yaw:0});
  assert.deepEqual(cameraPlacementPose({centerX:800,centerZ:-800},{yaw:90}),
    {x:13.25,z:-3.75,yaw:90});
  assert.ok(cameraPlacementPose({centerX:0,centerZ:0}).x!==null);
  const first=cameraPlacementPose({centerX:0,centerZ:0});
  const moved=cameraPlacementPose({centerX:2.5,centerZ:0.5},first);
  assert.notDeepEqual(first,moved,'sweeping camera moves item even when no ray intersects floor');
});

test('actual PlayCanvas prefab staging fragment enables a real clone at known non-null pose',()=>{
  const begin=game.indexOf('  const clearShopPreviewEntity=()=>{');
  const end=game.indexOf('  const renderMarket=()=>{',begin);
  assert.ok(begin>0&&end>begin);
  let cloneCalls=0,destroyCalls=0,added=0,meshAttachments=0;
  const obj=()=>({enabled:false,at:null,yaw:null,
    setPosition(x,y,z){this.at={x,y,z};},
    setEulerAngles(x,y,z){this.yaw=y;},
    destroy(){destroyCalls++;}
  });
  const template={clone(){cloneCalls++;return obj();}};
  const context={furnitureSupportModel,game:{world:{furniture:{instances:[]}}},isWindowPanel,shopOpen:true,shopPlacing:true,shopSelected:'plant',shopSelectedItemId:'legacy.plant',
    shopPose:cameraPlacementPose({centerX:0,centerZ:0}),
    shopPreviewEntity:null,shopPreviewType:null,marketGhost:{enabled:false},
    decorTemplates:new Map([['plant',template]]),app:{root:{addChild(){added++;}}},applySkuModel(){},
    meshyFurnitureDisplaySku:()=>null,meshyFurniture:{attach(){meshAttachments++;}}};
  const block=game.slice(begin,end);
  runInNewContext('(()=>{'+block+'\nsyncShopPreviewEntity();})()',context,{timeout:1000});
  assert.equal(cloneCalls,1);
  assert.equal(added,1);
  assert.equal(context.shopPreviewEntity.enabled,true);
  assert.equal(context.shopPreviewEntity.at.x,0);
  assert.equal(context.shopPreviewEntity.at.z,0);
  assert.equal(context.shopPreviewType,'plant|legacy.plant');
  assert.equal(meshAttachments,1);
  // Moving the camera never generates a second copy.
  context.shopPose=cameraPlacementPose({centerX:-2,centerZ:1},context.shopPose);
  runInNewContext('(()=>{'+block+'\nsyncShopPreviewEntity();})()',context,{timeout:1000});
  assert.equal(cloneCalls,1);
  assert.equal(context.shopPreviewEntity.at.x,-2);
  assert.equal(context.shopPreviewEntity.at.z,1);
  // Cancelling removes the floating instance rather than mutating home.
  context.shopPlacing=false;
  runInNewContext('(()=>{'+block+'\nsyncShopPreviewEntity();})()',context,{timeout:1000});
  assert.equal(destroyCalls,1);
  assert.equal(context.shopPreviewEntity,null);
});

test('renderMarket visibly selects exactly one card and enables valid 3D placement',()=>{
  const begin=game.indexOf('  const renderMarket=()=>{');
  const end=game.indexOf('  const renderWarehouse=()=>{',begin);
  assert.ok(begin>0&&end>begin);
  const makeEl=()=>({hidden:false,dataset:{},attrs:{},textContent:'',disabled:false,
    setAttribute(k,v){this.attrs[k]=v;},replaceChildren(){}});
  const selectedMark={hidden:true},otherMark={hidden:false};
  function card(type,mark){
    const c=makeEl(),classes=new Set();
    c.dataset.prefabId=type;c.dataset.itemId='legacy.'+type;
    c.classList={toggle(key,active){if(active)classes.add(key);else classes.delete(key);},
      contains(key){return classes.has(key);}};
    c.querySelector=()=>mark;
    return c;
  }
  const plant=card('plant',selectedMark),table=card('table',otherMark);
  const elements=new Map();
  for(const id of ['furnish-shop','furnish-warehouse','furnish-shop-toggle',
    'furnish-warehouse-toggle','furnish-edit-toggle','furniture-editor',
    'furnish-placement-guide','furnish-placing-name','furnish-placing-status',
    'furnish-place-cancel','furnish-placement-controls','furnish-preview',
    'furnish-buy','furnish-preview-turn','furnish-stock','hint',
    'furnish-variant-compare','furnish-variant-rows'])
    elements.set(id,makeEl());
  elements.get('furnish-stock').querySelectorAll=()=>[plant,table];
  const pos=cameraPlacementPose({centerX:0,centerZ:0});
  const visual={enabled:false,render:{material:null},setPosition(){},setLocalScale(){}};
  const state={
    isWindowPanel,syncWindowPlacementWalls(){},
    $:key=>elements.get(key),shopOpen:true,warehouseOpen:false,oneFingerMode:'pan',
    shopSelected:'plant',shopSelectedItemId:'legacy.plant',shopPlacing:true,shopPose:pos,
    shopListings:[{itemId:'legacy.plant',name:'Растение',prefabId:'plant',price:130}],
    game:{world:{furniture:newFurnitureWorld()},shop:newFurnitureShop()},
    buyMarketItem,editorContext:()=>({residents:[]}),editorMessage:r=>r,
    shopPreviewEntity:{enabled:true},syncShopPreviewEntity(){},
    marketGhost:visual,instanceRect,FURNITURE_CATALOG,MOUNTED_LIGHTS:{},
    ghostValid:{kind:'valid'},ghostInvalid:{kind:'invalid'},furnishMode:true,
    shopRoomCategory:null,shopFunctionCategory:null,
    shopTypeCategory:null,shopSearchText:'',
    selectShopCatalog:()=>[] // placement hides variants but still computes visible filters
  };
  runInNewContext('(()=>{'+game.slice(begin,end)+'\nrenderMarket();})()',state,{timeout:1500});
  assert.equal(plant.attrs['aria-pressed'],'true');
  assert.equal(table.attrs['aria-pressed'],'false');
  assert.equal(plant.classList.contains('selected-product'),true);
  assert.equal(table.classList.contains('selected-product'),false);
  assert.equal(selectedMark.hidden,false);
  assert.equal(otherMark.hidden,true);
  assert.equal(elements.get('furnish-placement-guide').hidden,false);
  assert.equal(elements.get('furnish-placing-name').textContent,'Растение');
  assert.equal(visual.enabled,true,'placement outline must show after Buy');
  assert.equal(elements.get('furnish-preview-turn').disabled,false);
  assert.match(elements.get('furnish-buy').textContent,/Купить и установить/);
});
test('shop selection and placement guidance is clear even when card list collapses',()=>{
  assert.match(game,/button.classList.toggle\('selected-product',active\)/);
  assert.match(game,/shopPose=projected;shopManualPose=false;renderMarket\(\)/);
  assert.match(html,/id="furnish-placement-guide"/);
  assert.match(html,/id="furnish-placing-name"/);
  assert.match(css,/#furnish-stock > button.selected-product/);
  assert.match(css,/\.furnish-placement-guide\[hidden\]\{display:none!important;/);
  assert.match(css,/\.furnish-selected-mark\[hidden\]\{display:none!important;/);
});

// Regression for the real Safari crash: a fake test DOM once contained an ID
// that the shipped HTML lacked. renderMarket() threw before selection or cloning.
test('all literal DOM selectors in live game code resolve to real HTML IDs',()=>{
  const ids=[...new Set([...game.matchAll(/\$\('([^']+)'\)/g)].map(match=>match[1]))];
  assert.ok(ids.length>80,'guard must cover the full running UI, not just shop stubs');
  const dynamic=[game,source('../src/cas-create-ui.js'),source('../src/hud-panel.js')].join('\n');
  for(const id of ids)assert.ok((html+dynamic).includes('id="'+id+'"')||dynamic.includes(".id='"+id+"'")||dynamic.includes("button('"+id+"'"),
    'Missing live DOM target #'+id+' (JavaScript would throw and abort the editor)');
  assert.match(html,/id="furnish-placement-controls" class="furnish-placement-controls"/);
});

import {furnitureSolidBounds,projectFurniturePose,proposeFurnitureMove} from '../src/furniture-layout.js';
import {newConstructionWorld} from '../src/construction.js';
import {restoreFurnitureWorld,rotateLocal,furnitureActionApproach} from '../src/furniture-catalog.js';
import {MARKET_OFFERS,storeMarketItem,restoreMarketItem} from '../src/furniture-shop.js';
import {createFurnitureEditor,snapFurnitureCoordinate} from '../src/furniture-editor.js';
import {ACTOR_RADIUS,findPath} from '../src/navigation.js';

const appliance=(sku,x,z,yaw=180)=>({
  instanceId:'shop-'+sku.split('.')[0]+'-1',itemDefinitionId:sku,prefabId:sku.split('.')[0],
  location:'home',x,z,yaw
});
const project=(world,item,raw,previous)=>projectFurniturePose(world,item,raw,
  {x:snapFurnitureCoordinate(raw.x),z:snapFurnitureCoordinate(raw.z),yaw:item.yaw},previous);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b);
test('measured non-grid kitchen row is tangent through all four real rotations',()=>{
  for(const yaw of [0,90,180,270]){
    const construction=newConstructionWorld(),furniture=newFurnitureWorld(),world={furniture,construction};
    const sink=appliance('sink.farm',9,0,yaw),stove=appliance('stove.modern',11,2,yaw);
    furniture.instances.push(sink,stove);
    const delta=rotateLocal(-.58-.4264800422,0,yaw);
    const raw={x:9+delta.x+.04,z:delta.z-.05},before=JSON.stringify(furniture);
    const pose=project(world,stove,raw);
    const local=rotateLocal(pose.x-9,pose.z,(360-yaw)%360);
    close(local.x,-.58-.4264800422);
    close(Math.abs(local.z),.438192046-.42); // align the nearer parallel edge
    const transaction=proposeFurnitureMove(furniture,stove.instanceId,pose,{construction});
    assert.ok(transaction.ok,transaction.reason);
    const saved=restoreFurnitureWorld(JSON.parse(JSON.stringify(transaction.world)));
    const moved=saved.instances.at(-1);
    assert.equal(moved.x,pose.x);assert.equal(moved.z,pose.z);
    assert.equal(JSON.stringify(furniture),before);
    const intrusion=rotateLocal(.003,0,yaw);
    assert.equal(proposeFurnitureMove(furniture,stove.instanceId,{
      ...pose,x:pose.x+intrusion.x,z:pose.z+intrusion.z},{construction}).reason,'collision');
    for(const [id,action] of [[sink.instanceId,'wash'],[stove.instanceId,'cook']]){
      const nav={furniture:saved,construction};
      assert.ok(findPath({x:6,z:0},furnitureActionApproach(nav,action,id),nav)?.length);
    }
  }
  assert.equal(ACTOR_RADIUS,.26);
});

test('same preview, purchase, move, history and storage preserve the measured wall row and wallet',()=>{
  const construction=newConstructionWorld();
  let world=newFurnitureWorld(),shop=newFurnitureShop();
  const first=JSON.stringify(world),row=[];
  for(const [id,x] of [['sink.farm',7],['stove.modern',8],['prep.oak',8.85]]){
    const item=appliance(id,x,-3.7);
    const pose=project({furniture:world,construction},item,item);
    const q=buyMarketItem(world,shop,id,pose,{construction});
    assert.ok(q.ok,id+' '+q.reason);
    const bought=q.world.instances.at(-1),b=furnitureSolidBounds(bought);
    assert.equal(bought.x,pose.x);assert.equal(bought.z,pose.z);close(b.minZ,-4.125);
    if(row.length)close(furnitureSolidBounds(row.at(-1)).maxX,b.minX);
    row.push(bought);world=q.world;shop=q.shop;
  }
  assert.equal(JSON.stringify(newFurnitureWorld()),first);
  const bytes=JSON.stringify({world,shop}),prep=row[2],id=prep.instanceId;
  assert.equal(buyMarketItem(world,shop,'sink.farm',row[0],{construction}).reason,'collision');
  assert.equal(JSON.stringify({world,shop}),bytes);
  const editor=createFurnitureEditor(world,shop);
  assert.equal(editor.commit(id,{...prep,z:prep.z-.004},{construction}).reason,'wall');
  assert.equal(editor.state().world.revision,world.revision);
  assert.equal(editor.commit(id,{...prep,z:-1},{construction,lockedInstanceIds:[id]}).reason,'reserved');
  assert.ok(editor.commit(id,{...prep,z:-1},{construction}).ok);
  assert.deepEqual(editor.undo().world.instances,world.instances);
  assert.equal(editor.redo().world.instances.at(-1).z,-1);
  const stored=storeMarketItem(world,shop,id,{construction});assert.ok(stored.ok);
  const restored=restoreMarketItem(stored.world,stored.shop,id,prep,{construction});
  assert.ok(restored.ok);assert.deepEqual(restored.world.instances,world.instances);
  assert.equal(restored.shop.credits,shop.credits);
});

test('wall, floor, corner and door guards use solid sections independent of actor clearance',()=>{
  const furniture=newFurnitureWorld(),construction={...newConstructionWorld(),legacy:false};
  const item=appliance('sink.farm',7,-1);furniture.instances.push(item);
  const world={furniture,construction},quote=p=>proposeFurnitureMove(furniture,item.instanceId,p,{construction});
  construction.wallEdges=[12,13,14,15].map(i=>({id:'h:'+i+',-7',axis:'h',i,j:-7}));
  construction.wallEdges.push({id:'v:12,-6',axis:'v',i:12,j:-6});
  const raw={x:6.7,z:-3.05},pose=project(world,item,raw);
  close(pose.z,-3.01);close(pose.x,6.65);assert.ok(quote(pose).ok);
  assert.equal(quote({...pose,x:pose.x-.005}).reason,'wall');
  assert.equal(quote({...pose,z:-3.25}).reason,'wall');
  construction.openings=[{type:'door',edgeIds:construction.wallEdges.slice(0,3).map(e=>e.id)}];
  assert.equal(quote(pose).reason,'blocked-opening');
  construction.wallEdges=[];construction.openings=[];
  assert.ok(quote({...pose,z:-3.25}).ok);
  construction.floorCells=construction.floorCells.filter(k=>k!=='13,-6');
  assert.equal(quote(pose).reason,'room-bounds');
});

test('grid fallback, bounded capture and measured furniture rotations do not mutate saved fixtures',()=>{
  const w=newFurnitureWorld(),before=JSON.stringify(w);
  const item=appliance('sink.farm',7,0);
  assert.deepEqual(project(w,item,{x:6.94,z:-2.09}),{x:7,z:-2,yaw:180});
  const wall=project(w,item,{x:7,z:-3.71});
  close(project(w,item,{x:7,z:-3.55},wall).z,wall.z);
  assert.equal(project(w,item,{x:7,z:-3.5},wall).z,-3.5);
  for(const offer of MARKET_OFFERS){
    const base={...item,itemDefinitionId:offer.itemId,prefabId:offer.prefabId,yaw:0};
    const a=furnitureSolidBounds(base);
    if(FURNITURE_CATALOG[base.prefabId].walkThrough){assert.equal(a,null);continue;}
    const b=furnitureSolidBounds({...base,yaw:90});
    assert.ok(a.maxX>a.minX&&a.maxZ>a.minZ,offer.itemId);
    close(b.maxX-b.minX,a.maxZ-a.minZ);close(b.maxZ-b.minZ,a.maxX-a.minX);
  }
  assert.equal(JSON.stringify(w),before);
});

test('tight placement leaves door swing and occupied kitchen approach clear',()=>{
  const furniture=newFurnitureWorld(),construction=newConstructionWorld();
  const sink=appliance('sink.farm',8,0),prep=appliance('prep.oak',10,0);
  furniture.instances.push(sink,prep);
  const quote=(x,z)=>proposeFurnitureMove(furniture,prep.instanceId,{x,z,yaw:180},{construction});
  assert.equal(quote(8,1.05).reason,'unreachable-kitchen');
  assert.equal(quote(3.43,-1.47).reason,'collision');
  assert.ok(quote(8,-2.5).ok);
});

test('removed starter opening and adjacent remaining wall use the edited shell',()=>{
  const furniture=newFurnitureWorld(),construction={...newConstructionWorld(),legacy:false,
    starterRemoved:['starter:north:12','starter:north:13','starter:north:14','starter:north:15']};
  const item=appliance('sink.farm',7,-2);furniture.instances.push(item);
  const raw={x:7,z:-3.94};
  const quote=x=>proposeFurnitureMove(furniture,item.instanceId,{...raw,x,yaw:180},{construction});
  assert.ok(quote(7).ok);assert.equal(quote(9).reason,'wall');
  close(project({furniture,construction},item,{x:9,z:-3.85}).z,-3.84);
});
