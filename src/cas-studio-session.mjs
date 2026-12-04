/** Pure appearance transaction: no DOM, storage, renderer or profile writer. */
import {restoreRecipe,migrateLegacy} from './appearance-recipe.mjs';
import {qualifiedRuntimeAppearance} from './cas-runtime-catalog.mjs';
const freeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){for(const v of Object.values(o))freeze(v);Object.freeze(o)}return o};
function canonical(raw){
 const r=raw?.schema===2?restoreRecipe(raw):migrateLegacy(raw);
 if(!qualifiedRuntimeAppearance(r))throw new TypeError('Unqualified studio appearance');
 r.slots=Object.fromEntries(Object.entries(r.slots).sort(([a],[b])=>a<b?-1:a>b?1:0));
 return freeze(r);
}
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const start=(s,recipe,intent)=>freeze({...s,revision:s.revision+1,pending:{ticket:s.revision+1,recipe,intent},retry:null,error:null});
export function createStudioAppearanceSession(initial,history=[]){
 return start({revision:0,committed:null,history:history.slice(-30).map(canonical),pending:null,retry:null,error:null},canonical(initial),'initial');
}
/** Only the current verified native receipt publishes a recipe/history entry.
 * Cancellation invalidates the ticket; the lifecycle lease must independently
 * prevent a replacement before previous native work drains. */
export function studioAppearanceReduce(s,a){
 switch(a.type){
 case 'request':{
  if(s.pending)return s;
  const recipe=canonical(a.recipe);
  if(equal(recipe,s.committed))return s;
  return start(s,recipe,s.committed?'change':'initial');
 }
 case 'undo':return s.pending||!s.history.length?s:start(s,s.history.at(-1),'undo');
 case 'retry':return s.pending||!s.retry?s:start(s,s.retry.recipe,s.retry.intent);
 case 'cancel':return !s.pending&&!s.retry&&!s.error?s:freeze({...s,pending:null,retry:null,error:null});
 case 'fail':return s.pending?.ticket!==a.ticket?s:freeze({...s,pending:null,retry:{recipe:s.pending.recipe,intent:s.pending.intent},error:String(a.reason??'preview-failed').slice(0,240)});
 case 'verify':{
  if(!s.pending||s.pending.ticket!==a.ticket)return s;
  const r=a.receipt;
  if(!r||r.ready!==true||r.bones!==104||r.visible!==true||r.fallback!==false)throw new Error('Unverified studio rig');
  const recipe=canonical(r.recipe);
  if(!equal(recipe,s.pending.recipe))throw new Error('Studio receipt recipe mismatch');
  let history=s.history;
  if(s.pending.intent==='change'&&s.committed)history=[...history,s.committed].slice(-30);
  else if(s.pending.intent==='undo')history=history.slice(0,-1);
  return freeze({...s,committed:recipe,history,pending:null,retry:null,error:null});
 }
 default:throw new TypeError('Unknown studio appearance action');
 }
}
