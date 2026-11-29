import {opportunityRows,opportunitiesEnabled} from './life-opportunities.js';
const cache=new WeakMap();
export function renderOpportunities(host,root,id,controlled,onAction){
 if(!host)return;
 const rows=opportunityRows(root,id),enabled=opportunitiesEnabled(root);
 const key=JSON.stringify([id,controlled,enabled,root.paused,rows]);
 if(cache.get(host)===key)return;cache.set(host,key);
 const d=host.ownerDocument,info=d.createElement('p');info.className='gc-biography-note';
 info.textContent='Необязательные продолжения личных историй. Отказ ничего не меняет.';
 const button=(label,fn)=>{const b=d.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',fn);return b;};
 const toggle=button(enabled?'Отключить предложения':'Включить предложения',()=>onAction(id,null,'toggle'));
 toggle.setAttribute('aria-pressed',String(enabled));toggle.disabled=!controlled;
 const controls=d.createElement('div');controls.className='skill-work-actions';controls.append(toggle);
 const nodes=[info,controls];
 if(enabled&&!rows.length){const p=d.createElement('p');p.className='gc-biography-empty';p.textContent='Пока нет подходящих возможностей.';nodes.push(p);}
 for(const o of rows){
  const card=d.createElement('article');card.className='skill-card';card.dataset.opportunity=o.kind;
  const title=d.createElement('strong');title.textContent=o.title;
  const reason=d.createElement('p');reason.className='skill-card-hint';reason.textContent=o.reason+(o.peer?' · '+o.peer:'');
  const actions=d.createElement('div');actions.className='skill-work-actions';
  for(const [label,mode] of [[o.action,'try'],['Не сейчас','later'],['Не предлагать','dismiss']]){
   const b=button(label,()=>onAction(id,o.key,mode));b.disabled=!controlled||(mode==='try'&&root.paused);actions.append(b);
  }card.append(title,reason,actions);nodes.push(card);
 }
 host.replaceChildren(...nodes);
}
