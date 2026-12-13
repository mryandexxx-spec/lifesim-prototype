import {OF_INTERIOR_DIR,ofInteriorSpec,ofInteriorFit} from './of-interior-assets.js';
import {MESHY_ROOM_V2_ENTRIES} from './meshy-room-v2-data.js';
import {MESHY_ROOM_V3_ENTRIES} from './meshy-room-v3-data.js';
/**
 * Cosmetic Meshy furniture catalog. No SKU, ownership, price, A* obstacle,
 * action/seat contact, mount or save changes. Values below are audited from
 * the exact optimized GLB POSITION accessors committed with this module.
 *
 * Source meshes are normalized by Meshy near [-0.5, +0.5]; these MUST be fit
 * to LifeSim's meter-like world dimensions (Alex/Mira ~2.05m display height).
 */
import {SOFA_LAYOUT,SOFA_POSE,PURCHASED_SEAT_PROFILES} from './pose-config.js';
import {BED_LAYOUT} from './bed-layout.js';
import {FURNITURE_CATALOG,furnitureRenderOrigin} from './furniture-catalog.js';

// The ratios are vertical ray intersections on the shipped triangles, measured
// from the floor to the occupied cushion or mattress as a fraction of GLB height.
// Fit art to the same support used by entry, exit, sleeping slots and foot IK.
const sofaTop=SOFA_LAYOUT.seatCenterY+SOFA_LAYOUT.seatHeight/2;
const chairTop=PURCHASED_SEAT_PROFILES.armchair.seatHeight;
const mattressTop=BED_LAYOUT.mattressY+BED_LAYOUT.mattressHeight/2;
const frontAtPositiveZ=new Set(['sofa','armchair','mirror','dresser','wardrobe','walllight']);

const entries=[
 // sku, prefabId, desired height in LifeSim world units, raw bounds min/max
 ['sofa.comfort','sofa',sofaTop/.555,[-.500,-.246,-.208],[.500,.244,.211]],
 ['sofa.loft','sofa',sofaTop/.535,[-.500,-.228,-.214],[.500,.222,.215]],
 ['armchair.wing','armchair',chairTop/.41,[-.375,-.500,-.390],[.374,.500,.389]],
 ['armchair.shell','armchair',chairTop/.565,[-.500,-.500,-.420],[.500,.500,.419]],
 ['bed.platform','bed',mattressTop/.625,[-.397,-.263,-.500],[.398,.261,.500]],
 ['bookcase.starter','bookcase',2.04,[-.322,-.500,-.218],[.324,.500,.216]],
 ['dresser.reed','dresser',1.19,[-.428,-.500,-.247],[.424,.500,.247]],
 ['floorlamp.tripod','floorlamp',2.04,[-.216,-.500,-.210],[.213,.500,.212]],
 ['legacy.plant','plant',1.53,[-.398,-.500,-.235],[.397,.500,.231]],
 ['mirror.panel','mirror',1.94,[-.214,-.500,-.154],[.203,.500,.153]],
 ['plant.palm','plant',1.87,[-.336,-.500,-.340],[.337,.499,.338]],
 // Meshy reconstructed flat woven rugs standing vertically. X rotation
 // lays them flat; height is explicitly constrained to 2cm and walk-through.
 ['rug.geo','rug',.018,[-.500,-.241,-.306],[.500,.242,.302]],
 ['rug.weave','rug',.018,[-.500,-.287,-.032],[.500,.287,.032]],
 // C3's authorized mount y/side remains authoritative; art centered on it.
 ['sconce.halo','walllight',.57,[-.315,-.500,-.497],[.313,.500,.500]],
 ['wardrobe.classic','wardrobe',2.24,[-.305,-.500,-.163],[.300,.500,.160]]
];
export const MESHY_FURNITURE_DIR='./assets/furniture/meshy-room-v1/';
export const MESHY_FURNITURE_SPECS=Object.freeze(Object.fromEntries(entries.map(
 ([sku,prefabId,height,min,max])=>[sku,Object.freeze({
   sku,prefabId,height,
   bounds:Object.freeze({min:Object.freeze([...min]),max:Object.freeze([...max])}),
   orientation:prefabId==='rug'?'flat':'upright',
   mount:prefabId==='walllight'?'wall':'floor'
 })]
)));
export const MESHY_FURNITURE_SKUS=Object.freeze(Object.keys(MESHY_FURNITURE_SPECS));
export const MESHY_FURNITURE_DISPLAY_HEIGHT=2.05; // same as Alex/Mira
export const MESHY_ROOM_V2_SPECS=Object.freeze(Object.fromEntries(
  MESHY_ROOM_V2_ENTRIES.map(item=>[item.sku,Object.freeze({
    ...item,bounds:Object.freeze({min:Object.freeze(item.bounds.min),max:Object.freeze(item.bounds.max)})
  })])));
export const MESHY_ROOM_V2_SKUS=Object.freeze(Object.keys(MESHY_ROOM_V2_SPECS));
export const MESHY_ROOM_V3_SPECS=Object.freeze(Object.fromEntries(
  MESHY_ROOM_V3_ENTRIES.map(item=>[item.sku,Object.freeze({
    ...item,bounds:Object.freeze({min:Object.freeze(item.bounds.min),max:Object.freeze(item.bounds.max)})
  })])));
export const MESHY_ROOM_V3_SKUS=Object.freeze(Object.keys(MESHY_ROOM_V3_SPECS));


// Preserve the original V2 source manifest. Only the live prep.oak spec selects
// the exact derived, versioned and hash-checked staged asset.
const PREP_OAK_B1=Object.freeze({...MESHY_ROOM_V2_SPECS['prep.oak'],
  assetFile:'prep.oak.b1-81b9e607.glb',thumbnailFile:'prep.oak.b1-81b9e607.png',thumbnailSha256:'c71c41e0ee6bc4bddb4d64429b8bf90b4fd432455da05750789b803c21289261',height:.9449999928474426,rotationY:0,
  bounds:Object.freeze({min:Object.freeze([-.5737688541412354,0,-.39989998936653137]),max:Object.freeze([.6044999957084656,.9449999928474426,.39989998936653137])}),
  sha256:'81b9e607115463899cc1e0cf3f24de98e476aec767a66a732e909f7e1ef2b0ac',bytes:303324,authoredSpace:'instance-local'});
const COFFEE_TABLE_S2=Object.freeze({...MESHY_ROOM_V2_SPECS['legacy.table'],
  assetFile:'legacy.table.s2-75f55ddc.glb',thumbnailFile:'legacy.table.s2-75f55ddc.png',
  thumbnailSha256:'c4ad22e4416a2398402b361a2289881e64eee25a4b9a0096195d7d44e526f731',
  height:.46000000834465027,rotationY:0,authoredSpace:'instance-local',
  bounds:Object.freeze({min:Object.freeze([-.6974999904632568,0,-.3626999855041504]),max:Object.freeze([.6974999904632568,.46000000834465027,.3626999855041504])}),
  sha256:'75f55ddca9fc98d4e0ab3790fa39efb17952c3b29f5fd155dacb2e0469c89897',bytes:296652});
// B2.2 A3: the source body keeps one uniform scale. Four attached feet put
// its burner under the unchanged cookware; the canonical gameplay footprint
// and original V2 source manifest stay intact. Authored coordinates fit as-is.
const STOVE_MODERN_B2=Object.freeze({...MESHY_ROOM_V2_SPECS['stove.modern'],
  assetFile:'stove.modern.b2-proportions-f6ce72bd.glb',
  thumbnailFile:'stove.modern.b2-proportions-23838b5e.png',
  thumbnailSha256:'23838b5ebd78a3bf8912542dae624b4582ad99137e9a7635103c4dd85b03a799',
  height:.987191409816742,rotationY:0,authoredSpace:'instance-local',
  bounds:Object.freeze({min:Object.freeze([-.22648004221916196,0,-.4381920461654663]),max:Object.freeze([.42648004221916197,.987191409816742,.4381920461654663])}),
  sha256:'f6ce72bdcca97c7187b073ec49c38b22f2ae1c4965968adb90315ea18d858b59',bytes:302048});
// Preserve the original V2 source manifest and save identity. Only the live
// farm representation selects the owner-accepted, authored-space GLB.
const SINK_FARM_Q_A1=Object.freeze({...MESHY_ROOM_V2_SPECS['sink.farm'],
  assetFile:'sink.farm.q-a1-72ded944.glb',thumbnailFile:'sink.farm.q-a1-72ded944.png',
  thumbnailSha256:'bee87ee8c4efa0dabb785c7cb13d3ba29b2563f42d46d8d30a53bfa9df58e760',height:1.2992682456970215,
  rotationY:0,authoredSpace:'instance-local',boundsSpace:'scene',
  bounds:Object.freeze({min:Object.freeze([-.5799999833106995,0,-.41999998688697815]),max:Object.freeze([.5799999833106995,1.2992682456970215,.41999998688697815])}),
  sha256:'72ded944669c15f70a64624b0820805766f4a0e83f08fe03e9660d426478aae8',bytes:35132});
// Native authored V1 geometry. Only catalog data identifies this asset;
// the motion consumer is shared with other compatible cabinet assets.
const AUTHORED_V1_SPECS=Object.freeze({
  'bed.aurora':Object.freeze({"sku":"bed.aurora","prefabId":"bed","assetFile":"bed.aurora.i1-0acd75cb.glb","bytes":1025856,"sha256":"0acd75cb1b6ef5a90c483d255f04cfac9a806e5bdadef6c3545502966c4ce792","height":1.38,"rotationY":0,"authoredSpace":"instance-local","boundsSpace":"scene","orientation":"upright","mount":"floor","bounds":{"min":[-1.2,0,-1.26123],"max":[1.2,1.38,1.234]},"thumbnailFile":"bed.aurora.i1-0acd75cb.png","thumbnailSha256":"f79f126a31028270d8535143ee7bb39701640a9c4f15a4c2f5fd38879247e3b8","noticeFile":"bed.aurora.i1-0acd75cb.NOTICE.txt","noticeSha256":"e2ad550f04077ee7515c48bd0b3d35702147b7bc8d5ccf864bdce53d6fe89d8e","bedding":{"version":1,"capability":"sleep","accent":"Warm_accent","coverColor":[0.306,0.38,0.471],"dim":0.65,"parts":[{"name":"Duvet_L","slot":"left","kind":"drape","anchor":[-0.56,0.48,1.12],"target":[-0.56,0.385,1.232],"scale":[1,0.65,0.028]},{"name":"Decor_blue_L","slot":"left","kind":"tuck","anchor":[-0.516275,0.775,-0.795],"target":[-0.516275,1.05,-0.83],"scale":[0.92,0.38,0.35]},{"name":"Decor_cream_L","slot":"left","kind":"tuck","anchor":[-0.547,0.699,-0.605],"target":[-0.535,1.2,-0.82],"scale":[0.9,0.32,0.35]},{"name":"Sleep_pillow_L","slot":"left","kind":"sleep","anchor":[-0.56,0.502,-0.755],"target":[-0.56,0.502,-0.755],"scale":[1,1,1]},{"name":"Duvet_R","slot":"right","kind":"drape","anchor":[0.56,0.48,1.12],"target":[0.56,0.385,1.232],"scale":[1,0.65,0.028]},{"name":"Decor_blue_R","slot":"right","kind":"tuck","anchor":[0.516275,0.775,-0.795],"target":[0.516275,1.05,-0.83],"scale":[0.92,0.38,0.35]},{"name":"Decor_cream_R","slot":"right","kind":"tuck","anchor":[0.547,0.699,-0.605],"target":[0.535,1.2,-0.82],"scale":[0.9,0.32,0.35]},{"name":"Sleep_pillow_R","slot":"right","kind":"sleep","anchor":[0.56,0.502,-0.755],"target":[0.56,0.502,-0.755],"scale":[1,1,1]},{"name":"Knit_throw","slot":"shared","kind":"drape","anchor":[0,0.48,1.12],"target":[0,0.39,1.253],"scale":[0.97,0.32,0.015]},{"name":"Decor_lumbar_pillow","slot":"shared","kind":"tuck","anchor":[0.025,0.649,-0.438],"target":[0,1.3,-0.85],"scale":[0.8,0.3,0.3]}]}}),
  'wardrobe.open':Object.freeze({"sku": "wardrobe.open", "prefabId": "wardrobe", "assetFile": "wardrobe.open.o1-5344530e.glb", "bytes": 535148, "sha256": "5344530ed87e28bb85c298f9502cb5286f89f6b2a44df3434517b77c8aaba84e", "height": 2.2, "rotationY": 0, "authoredSpace": "instance-local", "boundsSpace": "scene", "orientation": "upright", "mount": "floor", "bounds": {"min": [-0.8910000026226045, -2.4652480234976795e-08, -0.381], "max": [0.8910000026226045, 2.2, 0.15300000458955768]}, "articulation": {"version": 1, "capability": "clothing.organize", "contactCycle": "storage.contact.v1", "bodyClearance": [{"min": [-0.8910000026226045, -2.4652480234976795e-08, -0.3530000045895577], "max": [0.8910000026226045, 2.2, 0.15300000458955768]}, {"min": [-0.20789999514818194, 1.2781999349594118, -0.601], "max": [0.20789999514818194, 1.5862000346183778, 0.08700000196695329]}], "parts": [{"name": "storage-tray", "stationary": false, "translation": [0, 0, -0.22], "rotation": [0, 0, 0], "handles": [{"id": "tray-left", "point": [-0.112, 1.43, -0.371], "axis": [1, 0, 0], "outward": [0, 0, -1], "status": "grasp-preview", "side": "R", "section": [0.02, 0.02], "clearSpan": 0.132, "backClearance": 0.074}, {"id": "tray-right", "point": [0.112, 1.43, -0.371], "axis": [1, 0, 0], "outward": [0, 0, -1], "status": "grasp-preview", "side": "L", "section": [0.02, 0.02], "clearSpan": 0.132, "backClearance": 0.074}]}]}, "thumbnailFile": "wardrobe.open.o1-5344530e.png", "thumbnailSha256": "a5f780332cba6fc8e5bb99776d0458505bf9967620ce6af8a8dbbb6a5bdffc8f", "noticeFile": "wardrobe.open.o1-5344530e.NOTICE.txt", "noticeSha256": "b5e167ab27d098df69df2f5b0182db7e2f6cda1f332b24c57dd9b5d4c2d84ac4"}),
  'dresser.arch':Object.freeze({"sku": "dresser.arch", "prefabId": "dresser", "assetFile": "dresser.arch.g-d1-9dcd0ab8.glb", "bytes": 595996, "sha256": "9dcd0ab8c6040e4d13a4fdd6ab67b900d7483e905a9dd327e1ef6a479eeb2e9d", "height": 1.097499966621399, "rotationY": 0, "authoredSpace": "instance-local", "boundsSpace": "scene", "orientation": "upright", "mount": "floor", "bounds": {"min": [-0.8710169315338134, 0.0, -0.42900000000000005], "max": [0.8710169315338134, 1.097499966621399, 0.42127475906014444]}, "articulation": {"version": 1, "capability": "storage.inspect", "contactCycle": "storage.contact.v1", "bodyClearance": [{"min": [-0.8710179315338135, -1e-06, -0.4112757590601444], "max": [0.8710179315338135, 1.0975009666213988, 0.4212757590601444]}, {"min": [-0.7254498966631471, 0.7768465259982157, -0.6790010000000001], "max": [0.7261087352595749, 1.0090547130202232, 0.277398164106369]}], "parts": [{"name": "drawer-bottom", "stationary": true, "translation": [0, 0, 0], "rotation": [0, 0, 0], "handles": []}, {"name": "drawer-middle", "stationary": true, "translation": [0, 0, 0], "rotation": [0, 0, 0], "handles": []}, {"name": "drawer-top", "stationary": false, "translation": [0, 0, -0.25], "rotation": [0, 0, 0], "handles": [{"id": "pull-left", "point": [-0.4566823780535942, 0.8933407329818615, -0.41900000000000004], "axis": [1, 0, 0], "outward": [0, 0, -1], "status": "grasp-preview", "side": "R", "section": [0.02, 0.02], "clearSpan": 0.132, "backClearance": 0.074}, {"id": "pull-right", "point": [0.4558695385187847, 0.8933406803264669, -0.41900000000000004], "axis": [1, 0, 0], "outward": [0, 0, -1], "status": "grasp-preview", "side": "L", "section": [0.02, 0.02], "clearSpan": 0.132, "backClearance": 0.074}]}]}, "thumbnailFile": "dresser.arch.g-d1-9dcd0ab8.png", "thumbnailSha256": "e414d2d1d5674ae66a9a465c6cb710f25af1633b52a3f76e8c4501e4b80ca4a9"}),
  'wardrobe.classic':Object.freeze({"sku": "wardrobe.classic", "prefabId": "wardrobe", "assetFile": "wardrobe.classic.g-w1-e07d808f.glb", "bytes": 394172, "sha256": "e07d808f50f020a3993562cb9df4e3fa0dceff36a5e0190e59c37295a8fc5b53", "height": 2.239999771118164, "rotationY": 0, "authoredSpace": "instance-local", "boundsSpace": "scene", "orientation": "upright", "mount": "floor", "bounds": {"min": [-0.611983060836792, 0.0, -0.5089999979362905], "max": [0.611983060836792, 2.239999771118164, 0.27554847117832504]}, "articulation": {"version": 1, "capability": "clothing.organize", "contactCycle": "storage.contact.v1", "bodyClearance": [{"min": [-0.611983060836792, 0.0, -0.45907971145327764], "max": [0.611983060836792, 2.239999771118164, 0.27554847117832504]}, {"min": [-0.013180378394918944, 0.4242151810398102, -0.4584366341042938], "max": [0.5478121504143033, 2.1300461755523683, -0.37737520054934937], "yaw": -2.5}, {"min": [-0.0502613478408065, 0.4242151810398102, -0.5041293313122979], "max": [0.5107311809684159, 2.1300461755523683, -0.42306789775735343], "yaw": -7.5}, {"min": [-0.09118359396620906, 0.4242151810398102, -0.5464163345785635], "max": [0.4698089348430132, 2.1300461755523683, -0.46535490102361904], "yaw": -12.5}, {"min": [-0.1356356737685846, 0.4242151810398102, -0.5849758142746437], "max": [0.4253568550406377, 2.1300461755523683, -0.5039143807196992], "yaw": -17.5}, {"min": [-0.05576877314984935, 1.2299990190734864, -0.6895921401224498], "max": [0.00949991861627858, 1.5300009713897704, -0.41444585468055584], "yaw": -10.0}, {"min": [-0.5478121504143033, 0.4242151810398102, -0.45843663540425283], "max": [0.01318037839491894, 2.1300461755523683, -0.37737520054934937], "yaw": 2.5}, {"min": [-0.5107311809684159, 0.4242151810398102, -0.5041293326122569], "max": [0.05026134784080649, 2.1300461755523683, -0.42306789775735343], "yaw": 7.5}, {"min": [-0.4698089348430132, 0.4242151810398102, -0.5464163358785226], "max": [0.09118359396620906, 2.1300461755523683, -0.46535490102361904], "yaw": 12.5}, {"min": [-0.4253568550406377, 0.4242151810398102, -0.5849758155746028], "max": [0.13563567376858457, 2.1300461755523683, -0.5039143807196992], "yaw": 17.5}, {"min": [-0.00949991861627858, 1.2299990190734864, -0.6895921401224498], "max": [0.05576877314984935, 1.5300009713897704, -0.41444585468055584], "yaw": 10.0}], "parts": [{"name": "door-right", "translation": [0, 0, 0], "rotation": [0, -20, 0], "handles": [{"id": "pull-right", "point": [-0.5156961625853625, 1.38, -0.12121518699069626], "axis": [0, 1, 0], "outward": [0, 0, -1], "status": "grasp-preview", "side": "L", "section": [0.02, 0.02], "clearSpan": 0.24, "backClearance": 0.074}]}, {"name": "door-left", "translation": [0, 0, 0], "rotation": [0, 20, 0], "handles": [{"id": "pull-left", "point": [0.5156961625853625, 1.38, -0.12121518699069626], "axis": [0, 1, 0], "outward": [0, 0, -1], "status": "grasp-preview", "side": "R", "section": [0.02, 0.02], "clearSpan": 0.24, "backClearance": 0.074}]}, {"name": "drawer", "stationary": true, "translation": [0, 0, 0], "rotation": [0, 0, 0], "handles": []}]}, "thumbnailFile": "wardrobe.classic.g-w1-e07d808f.png", "thumbnailSha256": "00cee4cd3ad0e30dbd0b2c5effb89b37d05a8cf41bf448e51f3ee46a0973b6f7"}),
  'dresser.reed':Object.freeze({...MESHY_FURNITURE_SPECS['dresser.reed'],
    assetFile:'dresser.reed.q-d2-5f6d0817.glb',thumbnailFile:'dresser.reed.q-d2-5f6d0817.png',
    sha256:'5f6d08177ed9fb5ffc824806a9bdd65692389c77334fafcf89a859d2d4be2cd3',bytes:47412,
    height:1.190000057220459,rotationY:0,authoredSpace:'instance-local',boundsSpace:'scene',
    bounds:Object.freeze({min:Object.freeze([-.8999999761581421,0,-.42899999022483826]),max:Object.freeze([.8999999761581421,1.190000057220459,.3799999952316284])}),
    articulation:Object.freeze({version:1,capability:'storage.inspect',contactCycle:'storage.contact.v1',
      // Conservative fixture-local occupied envelopes, checked against
      // exact closed vertices and the selected drawer's entire translation.
      bodyClearance:Object.freeze([
        Object.freeze({min:Object.freeze([-.900001,0,-.429001]),max:Object.freeze([.900001,1.190001,.380001])}),
        Object.freeze({min:Object.freeze([-.775001,.809999,-.739001]),max:Object.freeze([.775001,1.050002,.290001])})
      ]),parts:Object.freeze([0,1,2].map(i=>Object.freeze({name:'drawer-'+i,stationary:i!==2,translation:Object.freeze([0,0,i===2?-.31:0]),rotation:Object.freeze([0,0,0]),handles:Object.freeze(i===2?[
      Object.freeze({id:'pull-left',point:Object.freeze([-0.3925634649935935,0.9383613146836111,-.419]),axis:Object.freeze([1,0,0]),outward:Object.freeze([0,0,-1]),status:'grasp-preview',side:'R',section:Object.freeze([.020,.020]),clearSpan:.132,backClearance:.074}),
      Object.freeze({id:'pull-right',point:Object.freeze([0.3925634649935935,0.9383613146836111,-.419]),axis:Object.freeze([1,0,0]),outward:Object.freeze([0,0,-1]),status:'grasp-preview',side:'L',section:Object.freeze([.020,.020]),clearSpan:.132,backClearance:.074})
    ]:[])})))})
  })
});

export function meshyFurnitureSpec(sku){
  if(typeof sku!=='string')return null;
  if(Object.hasOwn(AUTHORED_V1_SPECS,sku))return AUTHORED_V1_SPECS[sku];
  if(sku==='stove.modern')return STOVE_MODERN_B2;
  if(sku==='sink.farm')return SINK_FARM_Q_A1;
  if(sku==='prep.oak')return PREP_OAK_B1;
  if(sku==='legacy.table')return COFFEE_TABLE_S2;
  if(ofInteriorSpec(sku))return ofInteriorSpec(sku);
  if(Object.hasOwn(MESHY_FURNITURE_SPECS,sku))return MESHY_FURNITURE_SPECS[sku];
  if(Object.hasOwn(MESHY_ROOM_V2_SPECS,sku))return MESHY_ROOM_V2_SPECS[sku];
  return Object.hasOwn(MESHY_ROOM_V3_SPECS,sku)?MESHY_ROOM_V3_SPECS[sku]:null;
}
export function meshyFurnitureUrl(sku){
  if(Object.hasOwn(AUTHORED_V1_SPECS,sku))return MESHY_FURNITURE_DIR+AUTHORED_V1_SPECS[sku].assetFile;
  if(ofInteriorSpec(sku))return OF_INTERIOR_DIR+sku+'.glb';
  if(!meshyFurnitureSpec(sku))return null;
  if(sku==='stove.modern')return './assets/furniture/meshy-room-v2/'+STOVE_MODERN_B2.assetFile;
  if(sku==='sink.farm')return './assets/furniture/meshy-room-v2/'+SINK_FARM_Q_A1.assetFile;
  if(sku==='prep.oak')return './assets/furniture/meshy-room-v2/'+PREP_OAK_B1.assetFile;
  if(sku==='legacy.table')return './assets/furniture/meshy-room-v2/'+COFFEE_TABLE_S2.assetFile;
  if(Object.hasOwn(MESHY_ROOM_V3_SPECS,sku))
    return './assets/furniture/meshy-room-v3/'+(MESHY_ROOM_V3_SPECS[sku].assetFile??sku+'.glb');
  return Object.hasOwn(MESHY_ROOM_V2_SPECS,sku)
    ?'./assets/furniture/meshy-room-v2/'+MESHY_ROOM_V2_SPECS[sku].slug+'.glb'
    :MESHY_FURNITURE_DIR+(meshyFurnitureSpec(sku).assetFile??sku+'.glb');
}
/** Store thumbnails always use the same actual mesh as 3D placement. */
export function meshyFurnitureThumbnailUrl(sku){
  if(Object.hasOwn(AUTHORED_V1_SPECS,sku))return MESHY_FURNITURE_DIR+'thumbnails/'+AUTHORED_V1_SPECS[sku].thumbnailFile;
  if(ofInteriorSpec(sku))return OF_INTERIOR_DIR+'thumbnails/'+sku+'.png';
  const spec=meshyFurnitureSpec(sku);
  if(!spec)return null;
  if(Object.hasOwn(MESHY_ROOM_V3_SPECS,sku))
    return './assets/furniture/meshy-room-v3/thumbnails/'+(spec.thumbnailFile??sku+'.png');
  return Object.hasOwn(MESHY_ROOM_V2_SPECS,sku)
    ?'./assets/furniture/meshy-room-v2/thumbnails/'+(spec.thumbnailFile??spec.slug+'.png')
    :'./assets/furniture/meshy-room-v1/thumbnails/'+(spec.thumbnailFile??sku+'.png');
}

/**
 * The fit spans the existing, conservative game footprint, preserving all
 * actual interaction approach points and never changing the physics.
 * Return scale axes in the ORIGINAL GLB's coordinate system. For rugs, a
 * parent -90deg X pivot maps original Y->horizontal Z, Z->vertical Y.
 */
export function meshyFurnitureFit(sku){
  if(!Object.hasOwn(AUTHORED_V1_SPECS,sku)&&ofInteriorSpec(sku))return ofInteriorFit(sku);
  const spec=meshyFurnitureSpec(sku);
  if(!spec)return null;
  const def=FURNITURE_CATALOG[spec.prefabId];
  if(!def)throw Error('Missing footprint for '+sku);
  // Authored instance-local geometry must not be normalized into a generic box.
  if(spec.authoredSpace==='instance-local'){
    const {min,max}=spec.bounds,fp=def.footprint,eps=.00001;
    const size=max.map((v,i)=>v-min[i]);
    if(spec.mount!=='floor'||spec.rotationY!==0||spec.orientation!=='upright'||
      size.some(v=>!Number.isFinite(v)||v<=0)||Math.abs(min[1])>eps||
      min[0]<fp.minX-eps||max[0]>fp.maxX+eps||min[2]<fp.minZ-eps||max[2]>fp.maxZ+eps)
      throw Error('Invalid authored instance-local bounds: '+sku);
    return Object.freeze({sku,prefabId:spec.prefabId,rotationX:0,rotationY:0,
      scale:Object.freeze({x:1,y:1,z:1}),offset:Object.freeze({x:0,y:0,z:0}),
      footprint:Object.freeze({width:size[0],height:size[1],depth:size[2]}),mount:spec.mount});
  }
  const width=(def.footprint.maxX-def.footprint.minX)*.93;
  const fullDepth=(def.footprint.maxZ-def.footprint.minZ)*.93;
  // Collision includes the front skirt and padding of the old prefab. Keep
  // the rear within that envelope, but end the new cushion before the shins.
  const seatZ=spec.prefabId==='sofa'?SOFA_POSE.z-furnitureRenderOrigin('sofa').z
    :PURCHASED_SEAT_PROFILES[spec.prefabId]?.seatZ??null;
  const front=seatZ===null?-fullDepth/2:seatZ-.30;
  const depth=fullDepth/2-front;
  const centerZ=(front+fullDepth/2)/2;
  const {min,max}=spec.bounds;
  const size=[0,1,2].map(i=>max[i]-min[i]);
  if(size.some(x=>!Number.isFinite(x)||x<=0))throw Error('Invalid GLB bounds: '+sku);
  const flat=spec.orientation==='flat';
  const sx=width/size[0];
  const scale=flat
    ? {x:sx,y:depth/size[1],z:spec.height/size[2]}
    : {x:sx,y:spec.height/size[1],z:depth/size[2]};
  // Rotation is a cosmetic pivot; the old collision footprint remains canonical.
  const roomYaw={'legacy.tv':-90,'fixture.shower':90,'fixture.toilet':180,
    'chair.loft':180,'prep.oak':180,'sink.farm':180,'stove.modern':180};
  const yaw=roomYaw[sku]??spec.rotationY??0;
  if(Object.hasOwn(MESHY_ROOM_V2_SPECS,sku)||Object.hasOwn(MESHY_ROOM_V3_SPECS,sku)){
    const rawCenter=side=>(min[side]+max[side])/2;
    const height=sku==='chair.loft'?PURCHASED_SEAT_PROFILES.chair.seatHeight/.49:spec.height;
    const quarter=Math.abs(yaw)===90;
    const v2scale={x:(quarter?depth:width)/size[0],
      y:height/size[1],z:(quarter?width:depth)/size[2]};
    const cx=rawCenter(0)*v2scale.x,cz=rawCenter(2)*v2scale.z;
    const y=spec.mount==='wall'?1.65-rawCenter(1)*v2scale.y
      :spec.mount==='ceiling'?-max[1]*v2scale.y:-min[1]*v2scale.y;
    const sin=Math.round(Math.sin(yaw*Math.PI/180)),cos=Math.round(Math.cos(yaw*Math.PI/180));
    const offset={x:-cx*cos-cz*sin,y,z:centerZ+cx*sin-cz*cos};
    return Object.freeze({sku,prefabId:spec.prefabId,rotationX:0,
      rotationY:yaw,scale:Object.freeze(v2scale),offset:Object.freeze(offset),
      footprint:Object.freeze({width,depth,height}),
      mount:spec.mount});
  }
  // The root of purchased furniture is at its floor-cell center. Walllights
  // instead inherit the canonical C3 vertical wall mount and must be centered.
  const rotationY=frontAtPositiveZ.has(spec.prefabId)?180:0;
  const direction=rotationY?-1:1;
  const offset={
    x:-direction*(min[0]+max[0])*scale.x/2,
    y:flat ? -min[2]*scale.z+.006
      :spec.mount==='wall' ? -(min[1]+max[1])*scale.y/2
      :-min[1]*scale.y,
    z:flat ? (min[1]+max[1])*scale.y/2
      :centerZ-direction*(min[2]+max[2])*scale.z/2
  };
  return Object.freeze({
    sku,prefabId:spec.prefabId,rotationX:flat?-90:0,rotationY,
    scale:Object.freeze(scale),offset:Object.freeze(offset),
    footprint:Object.freeze({width,depth,height:spec.height}),
    mount:spec.mount
  });
}


/**
 * Visual aliases for original saved furniture. This is NEVER written to
 * household/world data: older saves retain the same instance IDs and SKUs.
 * Only products whose prefab has a matching Meshy model can be substituted.
 */
export const MESHY_STARTER_SKUS=Object.freeze({
  sofa:'sofa.comfort',
  bed:'bed.platform',
  plant:'legacy.plant',
  nightstand:'nightstand.open',table:'legacy.table',tv:'legacy.tv',
  counter:'fixture.counter',
  fridge:'fixture.fridge',shower:'fixture.shower',toilet:'fixture.toilet'
});
export function meshyStarterFurnitureSku(prefabId){
  return typeof prefabId==='string'&&
    Object.hasOwn(MESHY_STARTER_SKUS,prefabId)
    ?MESHY_STARTER_SKUS[prefabId]:null;
}
export function meshyFurnitureDisplaySku(itemId){
  if(meshyFurnitureSpec(itemId))return itemId;
  if(itemId==='legacy.sofa')return 'sofa.comfort';
  if(itemId==='legacy.bed')return 'bed.platform';
  if(itemId==='legacy.nightstand')return 'nightstand.open';
  return null;
}
