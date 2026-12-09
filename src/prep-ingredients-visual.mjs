// KPROP-04: recipe-aware render-only fixture props. No stock or simulation writes.
import {KITCHEN_RECIPES} from './kitchen.js';
const definitions={
  "vegetables": [
    "prep-vegetables-00d650fe.glb",
    "00d650fe49f50fd26ceb773dc376a0975480d1ad79a9744109534380c1f4f45d",
    87028,
    2022,
    1,
    [
      -0.17,
      0.9443504810333252,
      -0.269
    ],
    [
      -0.1625,
      0.017449379,
      -0.055,
      0.155,
      0.045465592,
      0.089
    ]
  ],
  "flour": [
    "prep-grain-flour-ad45a511.glb",
    "ad45a511dfd3408ed086f8d24c37721ef51359dd405eaaf247479b8fbac5a0b7",
    110896,
    1388,
    3,
    [
      -0.17,
      0.9449056386947632,
      0.16
    ],
    [
      -0.062629134,
      0,
      -0.037160427,
      0.062629134,
      0.188626304,
      0.037160427
    ]
  ],
  "rice": [
    "prep-grain-rice-93bd1826.glb",
    "93bd18261a99d24fa9983fa3a317ac3dcfa3137e673f99dde78031ba83dd6b07",
    122840,
    2416,
    4,
    [
      -0.17,
      0.9449061155319214,
      0.16
    ],
    [
      -0.065600001,
      0,
      -0.040378742,
      0.065600001,
      0.161600009,
      0.040378742
    ]
  ],
  "spaghetti": [
    "prep-grain-spaghetti-045bfb28.glb",
    "045bfb28740d42f3c3352416835da0dc5ce2ffe266c83a5b12844de34327c990",
    147604,
    1848,
    4,
    [
      -0.17,
      0.9448984861373901,
      0.16
    ],
    [
      -0.114399999,
      0,
      -0.033618313,
      0.114399999,
      0.044353697,
      0.033618313
    ]
  ],
  "milk": [
    "prep-milk-354f087d.glb",
    "354f087d7b1480d88c1e14e3c983d31914894e32a96d13871b219bba531fb6a0",
    21052,
    236,
    3,
    [
      0.3,
      0.9446687698364258,
      0.16
    ],
    [
      -0.030348059,
      0,
      -0.033481524,
      0.030348059,
      0.174249992,
      0.033481524
    ]
  ],
  "cream": [
    "prep-cream-be1d6ae4.glb",
    "be1d6ae4f3eacef196297fc1845d0b722877940283b19e599f91dcf07a77f05e",
    42564,
    512,
    3,
    [
      0.3,
      0.9446591138839722,
      0.16
    ],
    [
      -0.034001768,
      0,
      -0.038130627,
      0.034001768,
      0.06928654,
      0.038130627
    ]
  ],
  "herbs": [
    "prep-herbs-096892e9.glb",
    "096892e9b39120f809af793969bb27c3ff99efabcb36f1761a33786b4bc1989f",
    137604,
    1750,
    1,
    [
      0.07,
      0.9441643824951723,
      0.16
    ],
    [
      -0.026074686,
      0.000645344,
      -0.022412863,
      0.026074686,
      0.047856533,
      0.026371813
    ]
  ]
};
export const INGREDIENT_PROPS=Object.freeze(Object.fromEntries(Object.entries(definitions).map(([key,[file,sha256,bytes,triangles,materials,center,bounds]])=>[key,Object.freeze({url:'./assets/props/'+file,sha256,bytes,triangles,materials,center:Object.freeze(center),bounds:Object.freeze(bounds)})])));
const KEYS=Object.freeze(Object.keys(INGREDIENT_PROPS)),EMPTY=Object.freeze([]),PRACTICE=Object.freeze(['vegetables']);
const grains=Object.freeze({'cook.pancakes':'flour','cook.festival-pie':'flour','cook.pasta':'spaghetti','cook.herb-noodles':'spaghetti','cook.grain-bowl':'rice','cook.roast-tray':'rice'});
const dairy=Object.freeze({'cook.pancakes':'milk','cook.festival-pie':'milk','cook.gratin':'cream','cook.herb-noodles':'cream','cook.roast-tray':'cream'});
const plans=new Map(Object.values(KITCHEN_RECIPES).map(recipe=>{
 const r=recipe.requires,keys=[];
 if(r.vegetables>0)keys.push('vegetables');
 if(r.grains>0&&grains[recipe.id])keys.push(grains[recipe.id]);
 if(r.dairy>0&&dairy[recipe.id])keys.push(dairy[recipe.id]);
 if(r.herbs>0)keys.push('herbs');
 return [recipe.id,Object.freeze(keys)];
}));
export function prepIngredientPlan(recipeId,direct=false){return direct?PRACTICE:(plans.get(recipeId)||EMPTY);}
const resources=new WeakMap(),records=new WeakMap();
function shared(pc,app){
 if(resources.has(app))return resources.get(app);
 const all=new Map();resources.set(app,all);
 for(const key of KEYS){
  const asset=new pc.Asset('LifeSim prep ingredient '+key,'container',{url:INGREDIENT_PROPS[key].url});
  const state={asset,ready:false,failed:false};
  all.set(key,state);asset.once('error',()=>{state.failed=true;});asset.ready(()=>{if(!state.failed)state.ready=true;});
  app.assets.add(asset);app.assets.load(asset);
 }
 return all;
}
export function attachPrepIngredients(pc,app,fixture,fallback,mark){
 if(records.has(fixture))return;
 const root=new pc.Entity('LifeSim prep ingredients');fixture.addChild(mark(root));root.enabled=false;
 const r={pc,root,fallback,resources:shared(pc,app),models:new Map(),failed:new Set(),disposed:false,plan:EMPTY};
 records.set(fixture,r);root.once('destroy',()=>{r.disposed=true;records.delete(fixture);});
}
function admit(r,key){
 if(r.models.has(key))return r.models.get(key);
 const resource=r.resources.get(key);
 if(r.disposed||r.failed.has(key)||resource.failed||!resource.ready)return null;
 let model,holder;
 try{
  const spec=INGREDIENT_PROPS[key];model=resource.asset.resource.instantiateRenderEntity();
  const meshes=model.findComponents('render').flatMap(c=>c.meshInstances||[]);
  if(meshes.length<1||meshes.length>spec.materials)throw Error('ingredient mesh count');
  const samples=meshes.map(mi=>{const p=[];mi.mesh.getPositions(p);if(!p.length||p.length%3||p.some(x=>!Number.isFinite(x)))throw Error('ingredient vertices');return {node:mi.node,p};});
  holder=new r.pc.Entity('LifeSim ingredient '+key);holder.enabled=false;holder.setLocalPosition(...spec.center);r.root.addChild(holder);holder.addChild(model);
  const rec={holder,samples};r.models.set(key,rec);return rec;
 }catch(e){if(holder)holder.destroy();else model?.destroy();r.failed.add(key);console.warn('Prep ingredient admission failed',key,e);return null;}
}
export function syncPrepIngredients(fixture,fallback,active,board,recipeId,direct=false){
 const r=records.get(fixture);
 if(!r)return false; // caller owns unchanged legacy behavior
 const plan=active?prepIngredientPlan(recipeId,direct):EMPTY;r.plan=plan;
 let vegReady=false;
 for(const key of KEYS){
  const wanted=plan.includes(key)&&(key!=='vegetables'||board);
  const m=wanted?admit(r,key):r.models.get(key);
  if(m)m.holder.enabled=!!wanted;
  if(key==='vegetables'&&m&&wanted)vegReady=true;
 }
 r.root.enabled=plan.length>0;
 if(fallback)fallback.enabled=plan.includes('vegetables')&&!vegReady;
 return true;
}
export function prepIngredientsReceipt(pc,fixture){
 const r=records.get(fixture);if(!r||r.disposed)return null;
 const inv=new pc.Mat4().copy(fixture.getWorldTransform()).invert(),v=new pc.Vec3(),props=[];
 for(const [key,m] of r.models){
  if(!m.holder.enabled||!r.root.enabled||!fixture.enabled)continue;
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];let vertices=0;
  for(const sample of m.samples){
   const world=sample.node.getWorldTransform();
   for(let i=0;i<sample.p.length;i+=3){v.set(sample.p[i],sample.p[i+1],sample.p[i+2]);const q=inv.transformPoint(world.transformPoint(v));const a=[q.x,q.y,q.z];for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],a[j]);hi[j]=Math.max(hi[j],a[j]);}vertices++;}
  }
  props.push({key,lo,hi,vertices});
 }
 return {ready:[...r.resources.values()].every(s=>s.ready&&!s.failed),plan:r.plan,props,fallbackVisible:!!r.fallback?.enabled,failed:KEYS.filter(k=>r.failed.has(k)||r.resources.get(k).failed)};
}
