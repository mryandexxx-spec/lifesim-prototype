// A5A isolated semantic contract. No production assets are admitted by green diagnostic CI.
export const SCHEMA=2;
export const SLOTS=Object.freeze(['skin','iris','hair','brows','lashes','beard','moustache','stubble','footwear','upper','lower','socks','headwear','eyewear','earLeft','earRight','neckJewelry','wristLeft','wristRight','handJewelry']);
const own=(o,k)=>Object.hasOwn(o,k);
const plain=o=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&[Object.prototype,null].includes(Object.getPrototypeOf(o));
const exact=(o,keys)=>plain(o)&&Object.keys(o).length===keys.length&&keys.every(k=>own(o,k));
const id=s=>typeof s==='string'&&/^[a-z][a-z0-9_]{0,63}$/.test(s)&&!['constructor','prototype'].includes(s);
const slotId=s=>typeof s==='string'&&/^[a-z][A-Za-z0-9]{0,31}$/.test(s)&&!['constructor','prototype'].includes(s);
const fail=m=>{throw new TypeError('appearance: '+m)};
const copy=o=>JSON.parse(JSON.stringify(o));
const freeze=o=>{if(o&&typeof o==='object'){for(const v of Object.values(o))freeze(v);Object.freeze(o)}return o};
const candidate=(slot,model,sex,colors,source,extra={})=>({slot,model,sex,colors,source,tech:'SCOPED',art:'OPEN',device:'OPEN',admission:'lab',...extra});
const hold=(slot,model,reason)=>({slot,model,sex:['male','female'],colors:['original'],source:[],tech:'HOLD',art:'OPEN',device:'OPEN',admission:'hold',reason});
export const CATALOG=freeze([
 candidate('skin','reference_skin',['male','female'],['original','fair','light','medium','tan','deep'],['pigment-male','pigment-female']),
 candidate('iris','reference_iris',['male','female'],['brown','hazel','green','blue','grey'],['iris-webkit']),
 ...['short02','afro01','ponytail01'].map(m=>candidate('hair',m,['male','female'],['original','black','brown','blond','copper','grey'],['hair-1','hair-2','hair-female','hair-male','pigment-male','pigment-female'])),
 ...['eyebrow001','eyebrow005'].map(m=>candidate('brows',m,['male','female'],['original','black','brown','blond','copper','grey'],['brow-male','brow-female'])),
 ...['eyelashes01','eyelashes02'].map(m=>candidate('lashes',m,['male','female'],['original'],['hair-1','hair-2','hair-female','hair-male'])),
 ...['upper','lower'].flatMap(slot=>['male_casualsuit02','female_casualsuit02','female_sportsuit01'].map(model=>candidate(slot,model,[model.startsWith('female_')?'female':'male'],['original'],['wardrobe-original-parts']))),
 ...['upper','lower'].map(slot=>candidate(slot,'male_elegantsuit01',['male'],['original'],['wardrobe-original-parts'])),
 hold('hair','long01','unqualified long hair'),
 candidate('beard','viking',['male'],['original'],['viking']),
 candidate('beard','faun',['male'],['original'],['faun']),
 candidate('moustache','viking',['male'],['original'],['viking','faun']),
 candidate('stubble','reference_stubble',['male'],['brown','black','blond','copper','grey'],['viking','pigment-male'],{reason:'exact precomposited texture with selected skin; combined visual gate pending'}),
 candidate('headwear','cloche',['male','female'],['original','blue','red'],['hat-short','hat-afro','hat-pony','hat-runtime-webkit'],{reason:'red exercised during playback; visual A/B color evidence blue only; exact pair gate'}),
 hold('headwear','newsboy','rights conflict'),
 candidate('footwear','mary_jane',['female'],['original'],['footwear-v1']),candidate('footwear','ballet',['female'],['original'],['footwear-v1']),candidate('footwear','sneakers',['male'],['original'],['footwear-v1']),hold('footwear','boots','trouser intersection'),hold('footwear','heels','heel stance gate open'),hold('socks','ankle','independent sock gate open')
]);
export const WARDROBE_SOURCES=freeze({male:['male_casualsuit02','male_elegantsuit01'],female:['female_casualsuit02','female_sportsuit01']});
export const WARDROBE_SLOT_SOURCES=freeze({male:{upper:['male_casualsuit02','male_elegantsuit01'],lower:WARDROBE_SOURCES.male},female:{upper:WARDROBE_SOURCES.female,lower:WARDROBE_SOURCES.female}});
export const WARDROBE_MIXES=freeze({male_casualsuit02__male_elegantsuit01:'male_mix_casual_elegant',male_elegantsuit01__male_casualsuit02:'male_mix_elegant_casual',female_sportsuit01__female_casualsuit02:'female_mix_sport_casual'});
export function wardrobeKey(r){const u=r.slots.upper?.model,l=r.slots.lower?.model;return u&&l&&u!==l?WARDROBE_MIXES[u+'__'+l]??null:null;}
const lookup=(slot,model)=>CATALOG.find(x=>x.slot===slot&&x.model===model);
const noneAllowed=new Set(['footwear','beard','moustache','stubble','headwear','eyewear','earLeft','earRight','neckJewelry','wristLeft','wristRight','handJewelry']);
export const FACE_DEFAULT=Object.freeze([.5,0,0]);
export const FACE_RANGES=Object.freeze([Object.freeze([-1,1]),Object.freeze([-.5,.6]),Object.freeze([0,1])]);
export function validFaceAxes(a){return Array.isArray(a)&&a.length===3&&Object.keys(a).length===3&&a.every((v,i)=>Number.isFinite(v)&&v>=FACE_RANGES[i][0]&&v<=FACE_RANGES[i][1]);}
export function faceAxes(b){return b.face===undefined?FACE_DEFAULT.slice():b.face.axes.slice()}
export function withFaceAxes(b,axes){if(!validFaceAxes(axes))fail('face axes');const next=copy(b);if(axes.every((v,i)=>v===FACE_DEFAULT[i]))delete next.face;else next.face={version:1,axes:axes.slice()};return next;}
export function identityWeights(axes){if(!validFaceAxes(axes))fail('face axes');const w={};['jaw','cheeks','nose'].forEach((n,i)=>{w[n+'_neg']=Math.max(0,-axes[i]);w[n+'_pos']=Math.max(0,axes[i])});return w;}
export function appearanceFaceWeights(b){return {...identityWeights(faceAxes(b)),eyes_neg:.65,smile:.4,neck_pos:.3};}
function base(a,extended=false){
 if(!exact(a,extended&&own(a,'face')?['sex','axes','outfitId','face']:['sex','axes','outfitId'])||!['male','female'].includes(a.sex)||!Array.isArray(a.axes)||a.axes.length!==3||Object.keys(a.axes).length!==3||!a.axes.every(v=>Number.isFinite(v)&&v>=-1&&v<=1)||!id(a.outfitId)||a.outfitId.length<3||!a.outfitId.startsWith(a.sex+'_'))fail('legacy recipe');
 if(own(a,'face')&&(!extended||!exact(a.face,['version','axes'])||a.face.version!==1||!validFaceAxes(a.face.axes)))fail('face version or axes');
 return own(a,'face')?withFaceAxes(a,a.face.axes):copy(a);
}
function choice(s){
 if(s===null)return null; // explicit none; missing property means inherit legacy
 if(!exact(s,['model','color'])||!id(s.model)||!id(s.color))fail('selection shape');
 return copy(s);
}
// v1 remains byte-for-byte unchanged; proposed v2 wraps a detached copy, no live save mutation.
export function migrateLegacy(a){return {schema:SCHEMA,base:base(a),slots:{}}}
export function restoreRecipe(raw){
 if(!exact(raw,['schema','base','slots'])||raw.schema!==SCHEMA||!plain(raw.slots)||Object.keys(raw.slots).length>64)fail('schema');
 const entries=Object.entries(raw.slots).map(([k,v])=>{if(!slotId(k))fail('slot id');return [k,choice(v)]});
 return {schema:SCHEMA,base:base(raw.base,true),slots:Object.fromEntries(entries)};
}
const pair=(sex,hair)=>sex==='male'&&['short02','afro01'].includes(hair)||sex==='female'&&hair==='ponytail01';
export function project(raw,{mode='production'}={}){
 if(!['production','lab'].includes(mode))fail('mode');
 const r=restoreRecipe(raw),effective={},issues=[];
 for(const slot of SLOTS){
  if(!own(r.slots,slot)){effective[slot]={kind:'legacy'};continue}
  const s=r.slots[slot];
  if(s===null){effective[slot]=noneAllowed.has(slot)?{kind:'none'}:{kind:'legacy'};if(!noneAllowed.has(slot))issues.push({slot,reason:'none-not-qualified'});continue}
  const entry=lookup(slot,s.model);
  const reason=!entry?'unknown-model':entry.admission==='hold'?'hold':mode!=='lab'?'not-production-admitted':!entry.sex.includes(r.base.sex)?'sex-mismatch':!entry.colors.includes(s.color)?'unknown-color':null;
  if(reason){effective[slot]={kind:'legacy'};issues.push({slot,reason})}
  else effective[slot]={kind:'asset',model:s.model,color:s.color};
 }
 if(effective.headwear.kind==='asset'){
  const hair=effective.hair;
  if(hair.kind!=='asset'||!pair(r.base.sex,hair.model)){effective.headwear={kind:'legacy'};issues.push({slot:'headwear',reason:'unqualified-hair-pair'})}
 }
 for(const slot of ['brows','lashes'])if(effective[slot].kind==='asset'){
  const h=effective.hair;const expected=h.kind==='asset'?(slot==='brows'?(h.model==='short02'?'eyebrow001':'eyebrow005'):(h.model==='short02'?'eyelashes01':'eyelashes02')):null;
  if(effective[slot].model!==expected){effective[slot]={kind:'legacy'};issues.push({slot,reason:'unqualified-hair-profile'})}
 }
 const u=effective.upper,l=effective.lower;
 if(own(r.slots,'upper')||own(r.slots,'lower')){
  if(u.kind!=='asset'||l.kind!=='asset'||r.base.outfitId!==l.model||(u.model!==l.model&&!wardrobeKey(r))){issues.push({slot:'upper',reason:'unqualified-wardrobe-pair'},{slot:'lower',reason:'unqualified-wardrobe-pair'});effective.upper={kind:'legacy'};effective.lower={kind:'legacy'};}
 }
 for(const k of Object.keys(r.slots))if(!SLOTS.includes(k))issues.push({slot:k,reason:'unknown-slot'});
 return {effective,issues};
}
// Edit rejects unknown/HOLD/unsupported choice. Restore preserves unknown IDs so a newer
// catalog can recover them. Changing hair under an incompatible hat requires explicit removal.
export function proposeSelection(raw,slot,value,options={}){
 const r=restoreRecipe(raw);if(!SLOTS.includes(slot))fail('unknown slot');
 if(value===undefined)delete r.slots[slot];else r.slots[slot]=choice(value);
 const p=project(r,options);
 if(p.issues.some(x=>x.slot===slot||slot==='hair'&&['headwear','brows','lashes'].includes(x.slot)))fail('selection not admitted');
 return r;
}
export function listModels(slot,sex,{mode='production'}={}){
 return CATALOG.filter(x=>x.slot===slot&&x.sex.includes(sex)&&mode==='lab'&&x.admission==='lab').map(copy)
}
